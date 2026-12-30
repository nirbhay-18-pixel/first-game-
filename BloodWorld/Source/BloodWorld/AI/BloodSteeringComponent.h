// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// AI module: small, allocation-free steering helpers (Seek / Arrive / Flee / Combine)
// shared by NPCs and wildlife. Decision-making lives in ABloodNPCCharacter; this
// component only turns a goal into a desired velocity so it stays unit-testable.

#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "BloodSteeringComponent.generated.h"

UCLASS(ClassGroup = Blood, meta = (BlueprintSpawnableComponent))
class BLOODWORLD_API UBloodSteeringComponent : public UActorComponent
{
	GENERATED_BODY()

public:
	UBloodSteeringComponent();

	/** Desired velocity toward Target at MaxSpeed (cm/s), full speed to arrival. */
	UFUNCTION(BlueprintCallable, Category = "Blood|AI")
	FVector SeekVelocity(const FVector& Target, float MaxSpeed) const;

	/** Desired velocity that eases out inside SlowRadius so agents stop smoothly. */
	UFUNCTION(BlueprintCallable, Category = "Blood|AI")
	FVector ArriveVelocity(const FVector& Target, float MaxSpeed, float SlowRadius = 300.0f) const;

	/** Desired velocity away from Threat. Zero beyond PanicRadius. */
	UFUNCTION(BlueprintCallable, Category = "Blood|AI")
	FVector FleeVelocity(const FVector& Threat, float MaxSpeed, float PanicRadius = 800.0f) const;

	/** Weighted sum clamped to MaxSpeed. Weights let callers blend Seek+Flee etc. */
	UFUNCTION(BlueprintCallable, Category = "Blood|AI")
	FVector CombineVelocities(const TArray<FVector>& Velocities, const TArray<float>& Weights, float MaxSpeed) const;
};
