// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "BloodGameMode.h"
#include "BloodWorld.h"
#include "Player/BloodPlayerCharacter.h"
#include "Player/BloodPlayerController.h"
#include "UI/BloodHUD.h"
#include "World/BloodWorldLoader.h"
#include "SaveSystem/BloodSaveSubsystem.h"
#include "Engine/World.h"
#include "GameFramework/PlayerStart.h"
#include "EngineUtils.h"

ABloodGameMode::ABloodGameMode()
{
	DefaultPawnClass = ABloodPlayerCharacter::StaticClass();
	PlayerControllerClass = ABloodPlayerController::StaticClass();
	HUDClass = ABloodHUD::StaticClass();
	bStartPlayersAsSpectators = false;
}

void ABloodGameMode::PreBeginPlay()
{
	Super::PreBeginPlay();
	if (UWorld* World = GetWorld())
	{
		bool bHasLoader = false;
		for (TActorIterator<ABloodWorldLoader> It(World); It; ++It)
		{
			bHasLoader = true;
			break;
		}
		if (!bHasLoader)
		{
			World->SpawnActor<ABloodWorldLoader>(ABloodWorldLoader::StaticClass(), FVector::ZeroVector);
			UE_LOG(LogBloodWorld, Log, TEXT("World loader spawned by GameMode (PreBeginPlay)."));
		}
	}
}

void ABloodGameMode::BeginPlay()
{
	Super::BeginPlay();
	if (UGameInstance* GI = GetGameInstance())
	{
		if (UBloodSaveSubsystem* Saves = GI->GetSubsystem<UBloodSaveSubsystem>())
		{
			Saves->LoadSettingsOnBoot();
		}
	}
}

AActor* ABloodGameMode::ChoosePlayerStart(AController* Player)
{
	if (UWorld* World = GetWorld())
	{
		for (TActorIterator<APlayerStart> It(World); It; ++It)
		{
			return *It;
		}
		for (TActorIterator<ABloodWorldLoader> It(World); It; ++It)
		{
			if (It->PlayerSpawnLocationUE != FVector::ZeroVector)
			{
				return *It;
			}
		}
	}
	return Super::ChoosePlayerStart(Player);
}
