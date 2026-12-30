// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "SaveSystem/BloodSaveSubsystem.h"
#include "BloodWorld.h"
#include "SaveSystem/BloodSaveGame.h"
#include "Player/BloodPlayerCharacter.h"
#include "Inventory/BloodInventoryComponent.h"
#include "Missions/BloodMissionManager.h"
#include "Environment/BloodEnvironmentController.h"
#include "Vehicles/BloodVehiclePawn.h"
#include "Core/BloodTypes.h"
#include "Kismet/GameplayStatics.h"
#include "GameFramework/PlayerController.h"
#include "Engine/World.h"
#include "Misc/DateTime.h"
#include "GameFramework/GameUserSettings.h"

FString UBloodSaveSubsystem::GameplaySlotName(int32 Index1To3)
{
	return FString::Printf(TEXT("BloodSlot%d"), FMath::Clamp(Index1To3, 1, 3));
}

bool UBloodSaveSubsystem::SlotExists(const FString& SlotName) const
{
	return UGameplayStatics::DoesSaveGameExist(SlotName, 0);
}

void UBloodSaveSubsystem::DeleteSlot(const FString& SlotName)
{
	if (SlotExists(SlotName))
	{
		UGameplayStatics::DeleteGameInSlot(SlotName, 0);
	}
}

bool UBloodSaveSubsystem::HasAnySave() const
{
	for (int32 i = 1; i <= 3; ++i)
	{
		if (SlotExists(GameplaySlotName(i)))
		{
			return true;
		}
	}
	return false;
}

UBloodSaveGame* UBloodSaveSubsystem::LoadRawSave(const FString& SlotName) const
{
	if (!SlotExists(SlotName))
	{
		return nullptr;
	}
	USaveGame* Raw = UGameplayStatics::LoadGameFromSlot(SlotName, 0);
	return Cast<UBloodSaveGame>(Raw);
}

FString UBloodSaveSubsystem::DescribeSlot(const FString& SlotName) const
{
	const UBloodSaveGame* Save = const_cast<UBloodSaveSubsystem*>(this)->LoadRawSave(SlotName);
	if (!Save)
	{
		return FString(TEXT("Empty"));
	}
	FString Reason;
	if (!Save->Validate(Reason))
	{
		return FString::Printf(TEXT("Damaged save (%s)"), *Reason);
	}
	return FString::Printf(TEXT("%s - $%d, mission %d/%d"), *Save->SavedAtIso8601, Save->Money,
		Save->CompletedMissionIds.Num(), Save->CompletedMissionIds.Num() + (Save->MissionIndex >= Save->CompletedMissionIds.Num() ? 1 : 0));
}

void UBloodSaveSubsystem::CollectFromWorld(UBloodSaveGame* Save) const
{
	UWorld* World = GetWorld();
	if (!World)
	{
		return;
	}
	ABloodPlayerCharacter* Player = Cast<ABloodPlayerCharacter>(UGameplayStatics::GetPlayerCharacter(World, 0));
	if (Player)
	{
		// If driving, persist the vehicle position and place the player beside it on load.
		APawn* Controlled = Player->GetController() ? Player->GetController()->GetPawn() : nullptr;
		Save->PlayerTransform = Controlled ? Controlled->GetActorTransform() : Player->GetActorTransform();
		Save->Health = Player->GetCurrentHealth();
		Save->Stamina = Player->GetCurrentStamina();
		if (UBloodInventoryComponent* Inventory = Player->GetBloodInventory())
		{
			Save->Money = Inventory->GetMoney();
			Save->Items = Inventory->GetItems();
		}
	}
	for (TActorIterator<ABloodMissionManager> It(World); It; ++It)
	{
		Save->MissionIndex = It->GetCurrentMissionIndex();
		Save->CompletedMissionIds = It->GetCompletedMissionIds();
		break;
	}
	for (TActorIterator<ABloodEnvironmentController> It(World); It; ++It)
	{
		Save->WorldHour = It->GetWorldHour();
		Save->Weather = (int32)It->GetWeather();
		break;
	}
	Save->QualityPreset = StoredQualityPreset;
	Save->MasterVolume = StoredMasterVolume;
	Save->MusicVolume = StoredMusicVolume;
	Save->AmbientVolume = StoredAmbientVolume;
	Save->bInvertY = StoredInvertY;
}

bool UBloodSaveSubsystem::ApplyToWorld(const UBloodSaveGame& Save, FString& OutReason)
{
	UWorld* World = GetWorld();
	if (!World)
	{
		OutReason = TEXT("No world is loaded.");
		return false;
	}
	ABloodPlayerCharacter* Player = Cast<ABloodPlayerCharacter>(UGameplayStatics::GetPlayerCharacter(World, 0));
	if (!Player)
	{
		OutReason = TEXT("Player pawn not found; cannot load here.");
		return false;
	}

	// If the save was taken while driving, the stored transform is the vehicle's:
	// put the player on foot next to it rather than possessing anything implicitly.
	AActor* Controlled = Player->GetController() ? Player->GetController()->GetPawn() : nullptr;
	if (Cast<ABloodVehiclePawn>(Controlled))
	{
		OutReason = TEXT("Exit the vehicle before loading a save.");
		return false;
	}

	const FTransform& T = Save.PlayerTransform;
	Player->SetActorLocationAndRotation(T.GetLocation(), T.GetRotation().Rotator(), false, nullptr, ETeleportType::TeleportPhysics);

	Player->SetHealth(Save.Health);
	Player->SetStamina(Save.Stamina);
	if (UBloodInventoryComponent* Inventory = Player->GetBloodInventory())
	{
		Inventory->SetMoneyAndItems(Save.Money, Save.Items);
	}

	for (TActorIterator<ABloodMissionManager> It(World); It; ++It)
	{
		It->RestoreState(Save.MissionIndex, Save.CompletedMissionIds);
		break;
	}
	for (TActorIterator<ABloodEnvironmentController> It(World); It; ++It)
	{
		It->SetWorldHour(Save.WorldHour);
		It->ForceWeather((EBloodWeather)FMath::Clamp(Save.Weather, 0, 3));
		break;
	}
	UE_LOG(LogBloodWorld, Log, TEXT("Save applied: %s ($%d, mission %d)"), *Save.SlotName, Save.Money, Save.MissionIndex);
	return true;
}

bool UBloodSaveSubsystem::SaveToSlot(const FString& SlotName, FString& OutReason)
{
	UBloodSaveGame* Save = Cast<UBloodSaveGame>(UGameplayStatics::CreateSaveGameObject(UBloodSaveGame::StaticClass()));
	if (!Save)
	{
		OutReason = TEXT("Could not create save object.");
		return false;
	}
	Save->SlotName = SlotName;
	Save->SavedAtIso8601 = FDateTime::Now().ToString(TEXT("%Y-%m-%d %H:%M"));
	CollectFromWorld(Save);
	Save->RefreshChecksum();
	if (!UGameplayStatics::SaveGameToSlot(Save, SlotName, 0))
	{
		OutReason = TEXT("Write to save slot failed.");
		return false;
	}
	OnSaveCompleted.Broadcast();
	UE_LOG(LogBloodWorld, Log, TEXT("Saved to slot %s"), *SlotName);
	return true;
}

bool UBloodSaveSubsystem::LoadFromSlot(const FString& SlotName, FString& OutReason)
{
	UBloodSaveGame* Save = LoadRawSave(SlotName);
	if (!Save)
	{
		OutReason = FString::Printf(TEXT("Slot %s is empty."), *SlotName);
		return false;
	}
	if (!Save->Validate(OutReason))
	{
		UE_LOG(LogBloodWorld, Warning, TEXT("Load rejected (%s): %s"), *SlotName, *OutReason);
		return false;
	}
	return ApplyToWorld(*Save, OutReason);
}

void UBloodSaveSubsystem::ApplySettings(int32 QualityPreset, float MasterVolume, float MusicVolume, float AmbientVolume, bool bInvertY)
{
	StoredQualityPreset = FMath::Clamp(QualityPreset, 0, 4);
	StoredMasterVolume = FMath::Clamp(MasterVolume, 0.0f, 1.0f);
	StoredMusicVolume = FMath::Clamp(MusicVolume, 0.0f, 1.0f);
	StoredAmbientVolume = FMath::Clamp(AmbientVolume, 0.0f, 1.0f);
	StoredInvertY = bInvertY;

	if (UGameUserSettings* GUS = GEngine ? GEngine->GetGameUserSettings() : nullptr)
	{
		GUS->SetOverallScalabilityLevel(StoredQualityPreset);
		GUS->ApplyResolutionSettings(false);
	}

	UBloodSaveGame* Save = Cast<UBloodSaveGame>(UGameplayStatics::CreateSaveGameObject(UBloodSaveGame::StaticClass()));
	if (Save)
	{
		Save->SlotName = SettingsSlotName;
		Save->QualityPreset = StoredQualityPreset;
		Save->MasterVolume = StoredMasterVolume;
		Save->MusicVolume = StoredMusicVolume;
		Save->AmbientVolume = StoredAmbientVolume;
		Save->bInvertY = StoredInvertY;
		Save->RefreshChecksum();
		UGameplayStatics::SaveGameToSlot(Save, SettingsSlotName, 0);
	}
	OnSettingsChanged.Broadcast(StoredQualityPreset);
}

void UBloodSaveSubsystem::LoadSettingsOnBoot()
{
	UBloodSaveGame* Save = LoadRawSave(SettingsSlotName);
	if (!Save)
	{
		if (const UBloodGameSettings* Defaults = GetDefault<UBloodGameSettings>())
		{
			ApplySettings(Defaults->DefaultQualityPreset, 1.0f, 1.0f, 1.0f, false);
		}
		return;
	}
	StoredQualityPreset = Save->QualityPreset;
	StoredMasterVolume = Save->MasterVolume;
	StoredMusicVolume = Save->MusicVolume;
	StoredAmbientVolume = Save->AmbientVolume;
	StoredInvertY = Save->bInvertY;
	if (UGameUserSettings* GUS = GEngine ? GEngine->GetGameUserSettings() : nullptr)
	{
		GUS->SetOverallScalabilityLevel(StoredQualityPreset);
		GUS->ApplyResolutionSettings(false);
	}
	UE_LOG(LogBloodWorld, Log, TEXT("Settings loaded (quality=%d master=%.2f)"), StoredQualityPreset, StoredMasterVolume);
}
