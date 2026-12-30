// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// Missions module: linear mission chain from BloodCore world data with checkpoints,
// vehicle requirements, money rewards, HUD updates and save-state support.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BloodIntegration/BloodWorldData.h"
#include "BloodMissionManager.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_FourParams(FOnBloodMissionUpdated, FText, Title, FText, Objective, int32, Index, int32, Total);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FOnBloodMissionCompleted, FString, MissionId, int32, RewardMoney);

UCLASS(Blueprintable)
class BLOODWORLD_API ABloodMissionManager : public AActor
{
	GENERATED_BODY()

public:
	ABloodMissionManager();

	virtual void Tick(float DeltaSeconds) override;

	/** Called by the world loader once checkpoints exist. */
	UFUNCTION(BlueprintCallable, Category = "Blood|Missions")
	void Configure(const TArray<FBloodMissionData>& InMissions, const TArray<AActor*>& CheckpointsInOrder);

	UFUNCTION(BlueprintCallable, Category = "Blood|Missions")
	void NotifyObjectiveReached(const FString& MissionId, AActor* PlayerActor);

	UFUNCTION(BlueprintPure, Category = "Blood|Missions")
	int32 GetCurrentMissionIndex() const { return CurrentIndex; }

	UFUNCTION(BlueprintPure, Category = "Blood|Missions")
	TArray<FString> GetCompletedMissionIds() const { return CompletedMissionIds; }

	UFUNCTION(BlueprintPure, Category = "Blood|Missions")
	bool HasActiveMission() const { return CurrentIndex >= 0 && CurrentIndex < Missions.Num(); }

	UFUNCTION(BlueprintPure, Category = "Blood|Missions")
	FText GetCurrentObjectiveText() const;

	/** Current objective world position (for the minimap/HUD marker). Zero if none. */
	UFUNCTION(BlueprintPure, Category = "Blood|Missions")
	FVector GetCurrentObjectiveLocation() const;

	/** Save/load hook. */
	UFUNCTION(BlueprintCallable, Category = "Blood|Missions")
	void RestoreState(int32 Index, const TArray<FString>& Completed);

	UPROPERTY(BlueprintAssignable, Category = "Blood|Missions")
	FOnBloodMissionUpdated OnMissionUpdated;

	UPROPERTY(BlueprintAssignable, Category = "Blood|Missions")
	FOnBloodMissionCompleted OnMissionCompleted;

protected:
	virtual void BeginPlay() override;

private:
	void ActivateCurrent();
	void BroadcastUpdate();
	bool PlayerSatisfiesRequirement(AActor* PlayerActor) const;
	ABloodPlayerCharacter* FindPlayer() const;

	TArray<FBloodMissionData> Missions;
	TArray<TWeakObjectPtr<AActor>> Checkpoints;
	TArray<FString> CompletedMissionIds;
	int32 CurrentIndex = -1;
	float ProximityCheckTimer = 0.0f;
};
