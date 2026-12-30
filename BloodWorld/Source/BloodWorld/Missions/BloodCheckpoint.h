// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// Checkpoint actor: trigger volume + visible beacon marking the current mission objective.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BloodCheckpoint.generated.h"

class UBoxComponent;
class UStaticMeshComponent;
class UPointLightComponent;

UCLASS(Blueprintable)
class BLOODWORLD_API ABloodCheckpoint : public AActor
{
	GENERATED_BODY()

public:
	ABloodCheckpoint();

	UFUNCTION(BlueprintCallable, Category = "Blood|Missions")
	void SetBeaconActive(bool bActive);

	UFUNCTION(BlueprintPure, Category = "Blood|Missions")
	FString GetMissionId() const { return MissionId; }

	void SetMissionId(const FString& InMissionId) { MissionId = InMissionId; }

protected:
	virtual void BeginPlay() override;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Missions")
	FString MissionId;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Missions")
	UBoxComponent* TriggerBox = nullptr;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Missions")
	UStaticMeshComponent* BeaconMesh = nullptr;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Missions")
	UPointLightComponent* BeaconLight = nullptr;

private:
	UFUNCTION()
	void OnTriggerBeginOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult);
};
