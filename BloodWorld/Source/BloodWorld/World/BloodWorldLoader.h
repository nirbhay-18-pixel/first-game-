// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// World module: builds the Alpha test region at runtime from BloodCore world data.
// Ground/roads/water/vegetation use instanced static meshes (engine basic shapes as
// placeholders for licensed content); buildings/vehicles/NPCs/pickups/checkpoints are
// spawned from the contract data. The final shipping level replaces this builder with an
// editor-authored World Partition map + PCG scatter fed by the same JSON contract.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BloodIntegration/BloodWorldData.h"
#include "Core/BloodTypes.h"
#include "BloodWorldLoader.generated.h"

class UInstancedStaticMeshComponent;
class UBoxComponent;
class UStaticMeshComponent;

/** Trigger volume over a river segment; tagged BloodWaterVolume for the swim system. */
UCLASS(Blueprintable)
class BLOODWORLD_API ABloodWaterVolume : public AActor
{
	GENERATED_BODY()

public:
	ABloodWaterVolume();

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|World")
	UBoxComponent* VolumeBox = nullptr;
};

/** Money/health pickup. */
UCLASS(Blueprintable)
class BLOODWORLD_API ABloodPickup : public AActor
{
	GENERATED_BODY()

public:
	ABloodPickup();

	virtual void Tick(float DeltaSeconds) override;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|World")
	FString PickupKind; // money | health

protected:
	virtual void BeginPlay() override;

private:
	UFUNCTION()
	void OnTriggerBeginOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult);

	UPROPERTY(VisibleAnywhere, Category = "Blood|World")
	UStaticMeshComponent* Mesh = nullptr;

	UPROPERTY(VisibleAnywhere, Category = "Blood|World")
	UBoxComponent* TriggerBox = nullptr;

	float SpinPhase = 0.0f;
};

/** Petrol pump: repairs the player's vehicle for $100 when driven up to it. */
UCLASS(Blueprintable)
class BLOODWORLD_API ABloodPetrolPump : public AActor, public IBloodInteractable
{
	GENERATED_BODY()

public:
	ABloodPetrolPump();

	virtual void Interact_Implementation(AActor* Interactor) override;
	virtual FText GetInteractionPrompt_Implementation() override;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|World")
	int32 RepairCost = 100;

protected:
	UPROPERTY(VisibleAnywhere, Category = "Blood|World")
	UStaticMeshComponent* Mesh = nullptr;
};

/** Shop kiosk: sells a snack (+25 health) for $15. */
UCLASS(Blueprintable)
class BLOODWORLD_API ABloodShopKiosk : public AActor, public IBloodInteractable
{
	GENERATED_BODY()

public:
	ABloodShopKiosk();

	virtual void Interact_Implementation(AActor* Interactor) override;
	virtual FText GetInteractionPrompt_Implementation() override;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|World")
	int32 SnackCost = 15;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|World")
	float SnackHeal = 25.0f;

protected:
	UPROPERTY(VisibleAnywhere, Category = "Blood|World")
	UStaticMeshComponent* Mesh = nullptr;
};

UCLASS(Blueprintable)
class BLOODWORLD_API ABloodWorldLoader : public AActor
{
	GENERATED_BODY()

public:
	ABloodWorldLoader();

	virtual void BeginPlay() override;

	/** Resolve + parse the contract file. Returns false (and logs) if unavailable/invalid. */
	bool LoadWorldData(FBloodWorldData& OutData) const;

	/** Build the whole test region from loaded data. Called from BeginPlay. */
	bool BuildWorld(const FBloodWorldData& Data);

	const FBloodWorldData& GetWorldData() const { return LoadedData; }
	bool HasWorldData() const { return LoadedData.IsValid(); }

	/** UE location of the player spawn (used by BloodGameMode::ChoosePlayerStart fallback). */
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|World")
	FVector PlayerSpawnLocationUE = FVector::ZeroVector;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|World")
	bool bWorldBuilt = false;

	/** Override the contract path (project-relative). Empty = use BloodGameSettings. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|World")
	FString WorldDataPathOverride;

protected:
	UPROPERTY(VisibleAnywhere, Category = "Blood|World")
	USceneComponent* Root = nullptr;

	// One ISM per biome for ground cells (index: see BiomeIndex()).
	UPROPERTY(VisibleAnywhere, Category = "Blood|World")
	TArray<TObjectPtr<UInstancedStaticMeshComponent>> GroundISMs;

	UPROPERTY(VisibleAnywhere, Category = "Blood|World")
	UInstancedStaticMeshComponent* RoadISM = nullptr;

	UPROPERTY(VisibleAnywhere, Category = "Blood|World")
	UInstancedStaticMeshComponent* WaterISM = nullptr;

	UPROPERTY(VisibleAnywhere, Category = "Blood|World")
	UInstancedStaticMeshComponent* TrunkISM = nullptr;

	UPROPERTY(VisibleAnywhere, Category = "Blood|World")
	TArray<TObjectPtr<UInstancedStaticMeshComponent>> CanopyISMs;

	UPROPERTY(VisibleAnywhere, Category = "Blood|World")
	UInstancedStaticMeshComponent* BushISM = nullptr;

private:
	UInstancedStaticMeshComponent* MakeISM(const FName& Name, UStaticMesh* Mesh, const FLinearColor& Color, bool bCollide);
	void ApplyColor(UPrimitiveComponent* Component, const FLinearColor& Color) const;
	int32 BiomeIndex(const FString& Biome) const;
	FLinearColor BuildingColor(const FBloodBuildingData& Building) const;
	void AddSegmentInstance(UInstancedStaticMeshComponent* ISM, const FVector& From, const FVector& To, float WidthM, float ZTopCm, float ThicknessCm);

	FBloodWorldData LoadedData;
};
