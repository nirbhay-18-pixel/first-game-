// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// NPC module: pedestrians, villagers, shopkeepers, market guide and wildlife.
// - Steering via UBloodSteeringComponent; wander targets from the navmesh
//   (UNavigationSystemV1), with a streamed-ground fallback when no navmesh exists.
// - Daily routine hooks read the environment controller's world hour.
// - Reactions: flee a sprinting player or a fast nearby vehicle; step aside otherwise idle.
// - Dialogue: Interact cycles role lines and broadcasts to the HUD.
// - LOD: tick interval scales with distance to the player; far NPCs stop issuing movement.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "Core/BloodTypes.h"
#include "BloodNPCCharacter.generated.h"

class UBloodSteeringComponent;
class UStaticMeshComponent;

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FOnBloodDialogue, FText, Speaker, FText, Line);

UCLASS(Blueprintable)
class BLOODWORLD_API ABloodNPCCharacter : public ACharacter, public IBloodInteractable
{
	GENERATED_BODY()

public:
	ABloodNPCCharacter();

	virtual void Tick(float DeltaSeconds) override;

	// IBloodInteractable
	virtual void Interact_Implementation(AActor* Interactor) override;
	virtual FText GetInteractionPrompt_Implementation() override;

	UFUNCTION(BlueprintPure, Category = "Blood|NPC")
	EBloodNPCRole GetRole() const { return Role; }

	UFUNCTION(BlueprintCallable, Category = "Blood|NPC")
	void SetRole(EBloodNPCRole NewRole);

	/** Loader helper: contract role string ("pedestrian", "shopkeeper", ...) -> enum. */
	static EBloodNPCRole RoleFromString(const FString& RoleString);

	UPROPERTY(BlueprintAssignable, Category = "Blood|NPC")
	FOnBloodDialogue OnDialogue;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|NPC")
	EBloodNPCRole Role = EBloodNPCRole::Pedestrian;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|NPC")
	TArray<FText> DialogueLines;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|NPC")
	FText SpeakerName;

protected:
	virtual void BeginPlay() override;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|NPC")
	UStaticMeshComponent* BodyMesh = nullptr;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|AI")
	UBloodSteeringComponent* Steering = nullptr;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|NPC|Routine")
	float WanderRadius = 1200.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|NPC|Routine")
	float IdleChance = 0.35f;

private:
	enum class EBehavior : uint8 { Idle, Wander, GoHome, Flee };

	void DecideNextBehavior();
	void ApplySteering();
	bool PickWanderTarget(FVector& OutPoint) const;
	float GetWorldHour() const;
	FText RoleDisplayName() const;
	void ApplyRoleVisuals();

	EBehavior Behavior = EBehavior::Idle;
	FVector HomeLocation = FVector::ZeroVector;
	FVector CurrentTarget = FVector::ZeroVector;
	TWeakObjectPtr<AActor> CachedPlayer;
	TWeakObjectPtr<AActor> CachedEnvironment;
	float DecisionTimer = 0.0f;
	float SlowTimer = 0.0f;
	float FleeTimer = 0.0f;
	int32 DialogueIndex = 0;
	bool bPlayerSpottedSprint = false;
};
