// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "Missions/BloodMissionManager.h"
#include "BloodWorld.h"
#include "Missions/BloodCheckpoint.h"
#include "Player/BloodPlayerCharacter.h"
#include "Vehicles/BloodVehiclePawn.h"
#include "Inventory/BloodInventoryComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Engine/World.h"

ABloodMissionManager::ABloodMissionManager()
{
	PrimaryActorTick.bCanEverTick = true;
}

void ABloodMissionManager::BeginPlay()
{
	Super::BeginPlay();
}

void ABloodMissionManager::Configure(const TArray<FBloodMissionData>& InMissions, const TArray<AActor*>& CheckpointsInOrder)
{
	Missions = InMissions;
	Checkpoints.Reset();
	for (AActor* CheckpointActor : CheckpointsInOrder)
	{
		Checkpoints.Add(CheckpointActor);
	}
	CurrentIndex = Missions.Num() > 0 ? 0 : -1;
	ActivateCurrent();
}

void ABloodMissionManager::ActivateCurrent()
{
	for (int32 i = 0; i < Checkpoints.Num(); ++i)
	{
		if (ABloodCheckpoint* Checkpoint = Cast<ABloodCheckpoint>(Checkpoints[i].Get()))
		{
			Checkpoint->SetBeaconActive(i == CurrentIndex);
		}
	}
	BroadcastUpdate();
}

FText ABloodMissionManager::GetCurrentObjectiveText() const
{
	if (!HasActiveMission())
	{
		return FText::FromString(TEXT("All missions complete - free roam BLOODWORLD"));
	}
	const FBloodMissionData& Mission = Missions[CurrentIndex];
	FString Text = Mission.Title.ToString();
	if (Mission.bRequiresVehicle)
	{
		Text += TEXT(" (in a vehicle)");
	}
	return FText::FromString(Text);
}

FVector ABloodMissionManager::GetCurrentObjectiveLocation() const
{
	if (!HasActiveMission())
	{
		return FVector::ZeroVector;
	}
	if (CurrentIndex < Checkpoints.Num() && Checkpoints[CurrentIndex].IsValid())
	{
		return Checkpoints[CurrentIndex]->GetActorLocation();
	}
	return FBloodWorldData::ToUE(Missions[CurrentIndex].ObjectiveM, 0.0f);
}

void ABloodMissionManager::BroadcastUpdate()
{
	FText Title = FText::FromString(TEXT("BLOODWORLD"));
	FText Objective = GetCurrentObjectiveText();
	if (HasActiveMission())
	{
		Title = FText::FromString(Missions[CurrentIndex].Title);
	}
	OnMissionUpdated.Broadcast(Title, Objective, CurrentIndex, Missions.Num());
}

bool ABloodMissionManager::PlayerSatisfiesRequirement(AActor* PlayerActor) const
{
	if (!HasActiveMission() || !Missions[CurrentIndex].bRequiresVehicle)
	{
		return true;
	}
	// PlayerActor may be the character (on foot) or... possession means the controller
	// owns the vehicle while the character is hidden. Check the controller's pawn.
	const AActor* ActorToCheck = PlayerActor;
	if (const APawn* Pawn = Cast<APawn>(PlayerActor))
	{
		if (AController* Controller = Pawn->GetController())
		{
			ActorToCheck = Controller->GetPawn();
		}
	}
	return Cast<ABloodVehiclePawn>(ActorToCheck) != nullptr;
}

ABloodPlayerCharacter* ABloodMissionManager::FindPlayer() const
{
	return Cast<ABloodPlayerCharacter>(UGameplayStatics::GetPlayerCharacter(this, 0));
}

void ABloodMissionManager::NotifyObjectiveReached(const FString& MissionId, AActor* PlayerActor)
{
	if (!HasActiveMission())
	{
		return;
	}
	if (!Missions[CurrentIndex].Id.Equals(MissionId))
	{
		return;
	}
	if (!PlayerSatisfiesRequirement(PlayerActor))
	{
		UE_LOG(LogBloodWorld, Log, TEXT("Mission %s needs a vehicle - drive into the checkpoint."), *MissionId);
		BroadcastUpdate();
		return;
	}

	const FBloodMissionData Completed = Missions[CurrentIndex];
	CompletedMissionIds.Add(Completed.Id);
	if (ABloodPlayerCharacter* Player = FindPlayer())
	{
		if (UBloodInventoryComponent* Inventory = Player->GetBloodInventory())
		{
			Inventory->AddMoney(Completed.RewardMoney);
		}
	}
	OnMissionCompleted.Broadcast(Completed.Id, Completed.RewardMoney);
	UE_LOG(LogBloodWorld, Log, TEXT("Mission complete: %s (+$%d)"), *Completed.Id, Completed.RewardMoney);

	++CurrentIndex;
	if (HasActiveMission())
	{
		ActivateCurrent();
	}
	else
	{
		for (const TWeakObjectPtr<AActor>& Weak : Checkpoints)
		{
			if (ABloodCheckpoint* Checkpoint = Cast<ABloodCheckpoint>(Weak.Get()))
			{
				Checkpoint->SetBeaconActive(false);
			}
		}
		BroadcastUpdate();
	}
}

void ABloodMissionManager::RestoreState(int32 Index, const TArray<FString>& Completed)
{
	CompletedMissionIds = Completed;
	CurrentIndex = FMath::Clamp(Index, 0, FMath::Max(Missions.Num() - 1, 0));
	if (Missions.Num() == 0)
	{
		CurrentIndex = -1;
	}
	// If the save says everything is done, CurrentIndex may equal Num(); keep that valid.
	if (Completed.Num() >= Missions.Num() && Missions.Num() > 0)
	{
		CurrentIndex = Missions.Num();
	}
	ActivateCurrent();
}

void ABloodMissionManager::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (!HasActiveMission() || DeltaSeconds <= 0.0f)
	{
		return;
	}
	// Robust fallback: proximity check in case a trigger overlap was missed (e.g. teleport, fast vehicle entry).
	ProximityCheckTimer -= DeltaSeconds;
	if (ProximityCheckTimer > 0.0f)
	{
		return;
	}
	ProximityCheckTimer = 0.25f;
	ABloodPlayerCharacter* Player = FindPlayer();
	if (!Player)
	{
		return;
	}
	const FVector Objective = GetCurrentObjectiveLocation();
	const FVector PlayerLoc = Player->IsDrivingVehicle() && Player->GetController() && Player->GetController()->GetPawn()
		? Player->GetController()->GetPawn()->GetActorLocation()
		: Player->GetActorLocation();
	if (FVector::Dist2D(PlayerLoc, Objective) < 380.0f)
	{
		NotifyObjectiveReached(Missions[CurrentIndex].Id, Player);
	}
}
