// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// BloodIntegration: typed view of the BloodCore world-data contract (schema v1).
// Contract: BloodCore/contract/world.schema.json. Units in meters; +X east, +Z north in
// contract space. Convert with ToUE() (meters -> Unreal cm, X east, Y north).

#pragma once

#include "CoreMinimal.h"
#include "BloodWorldData.generated.h"

USTRUCT(BlueprintType)
struct FBloodZoneData
{
	GENERATED_BODY()

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Id;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Kind; // city | village | forest | highway

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FVector2D CenterM = FVector2D::ZeroVector;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	float RadiusM = 0.0f;
};

USTRUCT(BlueprintType)
struct FBloodBuildingData
{
	GENERATED_BODY()

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Id;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Kind; // residential | commercial | shop | petrol | house | market | barn

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FVector2D PosM = FVector2D::ZeroVector;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FVector2D SizeM = FVector2D(20.0f, 20.0f);

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	float HeightM = 10.0f;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	float RotDeg = 0.0f;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString ZoneId;
};

USTRUCT(BlueprintType)
struct FBloodRoadData
{
	GENERATED_BODY()

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Id;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Kind; // city_grid | rural | highway

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FVector2D> PointsM;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<int32> Bridges; // segment indices that are bridges
};

USTRUCT(BlueprintType)
struct FBloodVegetationData
{
	GENERATED_BODY()

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FVector2D PosM = FVector2D::ZeroVector;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Kind; // tree | bush | garden_tree

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	float Scale = 1.0f;
};

USTRUCT(BlueprintType)
struct FBloodVehicleSpawnData
{
	GENERATED_BODY()

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Kind; // car | motorcycle

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FVector2D PosM = FVector2D::ZeroVector;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	float RotDeg = 0.0f;
};

USTRUCT(BlueprintType)
struct FBloodNPCSpawnData
{
	GENERATED_BODY()

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Role; // pedestrian | shopkeeper | villager | market_guide

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FVector2D PosM = FVector2D::ZeroVector;
};

USTRUCT(BlueprintType)
struct FBloodPickupSpawnData
{
	GENERATED_BODY()

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Kind; // money | health

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FVector2D PosM = FVector2D::ZeroVector;
};

USTRUCT(BlueprintType)
struct FBloodMissionData
{
	GENERATED_BODY()

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Id;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FString Title;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FVector2D ObjectiveM = FVector2D::ZeroVector;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	bool bRequiresVehicle = false;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	int32 RewardMoney = 0;
};

/** Full parsed BLOODWORLD world (contract v1). */
USTRUCT(BlueprintType)
struct BLOODWORLD_API FBloodWorldData
{
	GENERATED_BODY()

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	int32 SchemaVersion = 0;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	int32 Seed = 0;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	float WorldSizeM = 2400.0f;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	int32 Cells = 0;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	float CellM = 50.0f;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<float> ElevationM;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FString> Biomes;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FBloodZoneData> Zones;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FVector2D> RiverPointsM;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	float RiverWidthM = 26.0f;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FBloodRoadData> Roads;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FBloodBuildingData> Buildings;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FBloodVegetationData> Vegetation;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	FVector2D PlayerSpawnM = FVector2D::ZeroVector;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FBloodVehicleSpawnData> Vehicles;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FBloodNPCSpawnData> NPCs;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FVector2D> Wildlife;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FBloodPickupSpawnData> Pickups;

	UPROPERTY(VisibleAnywhere, Category = "Blood")
	TArray<FBloodMissionData> Missions;

	/** Contract meters (X=east, Y=north) -> Unreal cm. Z is already cm. */
	static FVector ToUE(const FVector2D& InMeters, float ZCentimeters = 0.0f)
	{
		return FVector(InMeters.X * 100.0f, InMeters.Y * 100.0f, ZCentimeters);
	}

	/** Contract meters -> Unreal yaw degrees (Unreal yaw 0 = +X east, CCW seen from above). */
	static float RotDegToYaw(float ContractRotDeg) { return ContractRotDeg; }

	/** Nearest-cell ground elevation in meters (contract space). Returns 0 if no elevation grid. */
	float GroundHeightM(const FVector2D& MeterXZ) const;

	/** UE ground Z (cm) at a contract point, including a small clearance. */
	float GroundZAt(const FVector2D& MeterXZ, float ClearanceM = 0.0f) const
	{
		return (GroundHeightM(MeterXZ) + ClearanceM) * 100.0f;
	}

	bool IsValid() const { return SchemaVersion == 1 && Cells > 0 && Zones.Num() > 0; }

	/** Load + parse a contract JSON file. Returns false and fills OutError on any problem. */
	static bool LoadFromFile(const FString& AbsolutePath, FBloodWorldData& OutData, FString& OutError);

	/** Parse contract JSON text. Returns false and fills OutError on any problem. */
	static bool ParseFromJson(const FString& JsonText, FBloodWorldData& OutData, FString& OutError);
};
