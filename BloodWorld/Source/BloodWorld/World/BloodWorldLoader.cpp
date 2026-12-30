// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "World/BloodWorldLoader.h"
#include "BloodWorld.h"
#include "Environment/BloodEnvironmentController.h"
#include "Missions/BloodCheckpoint.h"
#include "Missions/BloodMissionManager.h"
#include "NPC/BloodNPCCharacter.h"
#include "Player/BloodPlayerCharacter.h"
#include "Vehicles/BloodVehiclePawn.h"
#include "Inventory/BloodInventoryComponent.h"
#include "Components/BoxComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "GameFramework/PlayerStart.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/Paths.h"
#include "EngineUtils.h"

// ------------------------------------------------------------------ helpers

ABloodWaterVolume::ABloodWaterVolume()
{
	PrimaryActorTick.bCanEverTick = false;
	VolumeBox = CreateDefaultSubobject<UBoxComponent>(TEXT("VolumeBox"));
	SetRootComponent(VolumeBox);
	VolumeBox->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
	VolumeBox->SetCollisionObjectType(ECC_WorldDynamic);
	VolumeBox->SetCollisionResponseToAllChannels(ECR_Ignore);
	VolumeBox->SetCollisionResponseToChannel(ECC_Pawn, ECR_Overlap);
	VolumeBox->SetGenerateOverlapEvents(true);
	Tags.Add(FName(TEXT("BloodWaterVolume")));
}

ABloodPickup::ABloodPickup()
{
	PrimaryActorTick.bCanEverTick = true;
	TriggerBox = CreateDefaultSubobject<UBoxComponent>(TEXT("TriggerBox"));
	SetRootComponent(TriggerBox);
	TriggerBox->InitBoxExtent(FVector(90.0f, 90.0f, 110.0f));
	TriggerBox->SetCollisionProfileName(TEXT("Trigger"));
	TriggerBox->SetGenerateOverlapEvents(true);

	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	Mesh->SetupAttachment(TriggerBox);
	Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Mesh->SetRelativeLocation(FVector(0.0f, 0.0f, 60.0f));
	Mesh->SetRelativeScale3D(FVector(0.35f, 0.35f, 0.35f));
	if (const UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere")))
	{
		Mesh->SetStaticMesh(Sphere);
	}
}

void ABloodPickup::BeginPlay()
{
	Super::BeginPlay();
	TriggerBox->OnComponentBeginOverlap.AddDynamic(this, &ABloodPickup::OnTriggerBeginOverlap);
	if (const UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial")))
	{
		if (UMaterialInstanceDynamic* MID = Mesh->CreateDynamicMaterialInstance(0, Base))
		{
			MID->SetVectorParameterValue(TEXT("Color"), PickupKind == TEXT("health") ? FLinearColor(0.85f, 0.2f, 0.25f) : FLinearColor(0.95f, 0.8f, 0.2f));
		}
	}
	SpinPhase = FMath::FRandRange(0.0f, 6.28f);
}

void ABloodPickup::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	SpinPhase += DeltaSeconds * 2.0f;
	if (Mesh)
	{
		Mesh->SetRelativeRotation(FRotator(0.0f, SpinPhase * 57.29f, 0.0f));
		Mesh->SetRelativeLocation(FVector(0.0f, 0.0f, 60.0f + FMath::Sin(SpinPhase * 1.7f) * 12.0f));
	}
}

void ABloodPickup::OnTriggerBeginOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult)
{
	ABloodPlayerCharacter* Player = Cast<ABloodPlayerCharacter>(OtherActor);
	if (!Player)
	{
		return;
	}
	if (PickupKind == TEXT("health"))
	{
		Player->AddHealth(30.0f);
	}
	else
	{
		if (UBloodInventoryComponent* Inventory = Player->GetBloodInventory())
		{
			Inventory->AddMoney(50);
		}
	}
	UE_LOG(LogBloodWorld, Log, TEXT("Pickup collected: %s"), *PickupKind);
	Destroy();
}

ABloodPetrolPump::ABloodPetrolPump()
{
	PrimaryActorTick.bCanEverTick = false;
	USceneComponent* RootComp = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	SetRootComponent(RootComp);
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	Mesh->SetupAttachment(RootComp);
	if (const UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")))
	{
		Mesh->SetStaticMesh(Cube);
	}
	Mesh->SetRelativeScale3D(FVector(1.2f, 0.6f, 1.8f));
	Mesh->SetRelativeLocation(FVector(0.0f, 0.0f, 90.0f));
}

void ABloodPetrolPump::Interact_Implementation(AActor* Interactor)
{
	ABloodPlayerCharacter* Player = Cast<ABloodPlayerCharacter>(Interactor);
	if (!Player || !Player->GetController())
	{
		return;
	}
	ABloodVehiclePawn* Vehicle = Cast<ABloodVehiclePawn>(Player->GetController()->GetPawn());
	UBloodInventoryComponent* Inventory = Player->GetBloodInventory();
	if (!Vehicle)
	{
		UE_LOG(LogBloodWorld, Log, TEXT("Petrol pump: drive a vehicle up to repair it."));
		return;
	}
	if (Vehicle->GetHealth01() >= 0.999f)
	{
		UE_LOG(LogBloodWorld, Log, TEXT("Petrol pump: vehicle already fully repaired."));
		return;
	}
	if (Inventory && Inventory->SpendMoney(RepairCost))
	{
		Vehicle->RepairVehicle(100.0f);
		UE_LOG(LogBloodWorld, Log, TEXT("Petrol pump: vehicle repaired (-$%d)."), RepairCost);
	}
	else
	{
		UE_LOG(LogBloodWorld, Log, TEXT("Petrol pump: need $%d to repair."), RepairCost);
	}
}

FText ABloodPetrolPump::GetInteractionPrompt_Implementation()
{
	return FText::FromString(TEXT("E - Repair vehicle ($100)"));
}

ABloodShopKiosk::ABloodShopKiosk()
{
	PrimaryActorTick.bCanEverTick = false;
	USceneComponent* RootComp = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	SetRootComponent(RootComp);
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	Mesh->SetupAttachment(RootComp);
	if (const UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")))
	{
		Mesh->SetStaticMesh(Cube);
	}
	Mesh->SetRelativeScale3D(FVector(2.4f, 1.6f, 2.6f));
	Mesh->SetRelativeLocation(FVector(0.0f, 0.0f, 130.0f));
}

void ABloodShopKiosk::Interact_Implementation(AActor* Interactor)
{
	ABloodPlayerCharacter* Player = Cast<ABloodPlayerCharacter>(Interactor);
	if (!Player)
	{
		return;
	}
	UBloodInventoryComponent* Inventory = Player->GetBloodInventory();
	if (Inventory && Inventory->SpendMoney(SnackCost))
	{
		Player->AddHealth(SnackHeal);
		UE_LOG(LogBloodWorld, Log, TEXT("Shop: snack bought (-$%d, +%.0f HP)."), SnackCost, SnackHeal);
	}
	else
	{
		UE_LOG(LogBloodWorld, Log, TEXT("Shop: snack costs $%d."), SnackCost);
	}
}

FText ABloodShopKiosk::GetInteractionPrompt_Implementation()
{
	return FText::FromString(TEXT("E - Buy snack ($15)"));
}

// ------------------------------------------------------------------ loader

ABloodWorldLoader::ABloodWorldLoader()
{
	PrimaryActorTick.bCanEverTick = false;
	Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	SetRootComponent(Root);

	const UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	const UStaticMesh* Cylinder = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));

	// Biome ground colors (placeholder materials; authored PBR set replaces these).
	const FLinearColor BiomeColors[6] = {
		FLinearColor(0.25f, 0.35f, 0.62f), // water (riverbed under water slabs)
		FLinearColor(0.32f, 0.52f, 0.26f), // grass
		FLinearColor(0.22f, 0.38f, 0.2f),  // forest floor
		FLinearColor(0.45f, 0.45f, 0.47f), // rock
		FLinearColor(0.5f, 0.5f, 0.52f),   // urban concrete
		FLinearColor(0.62f, 0.53f, 0.34f), // farmland
	};
	const TCHAR* BiomeNames[6] = { TEXT("Water"), TEXT("Grass"), TEXT("Forest"), TEXT("Rock"), TEXT("Urban"), TEXT("Farm") };
	for (int32 i = 0; i < 6; ++i)
	{
		GroundISMs.Add(MakeISM(FName(*FString::Printf(TEXT("Ground%s"), BiomeNames[i])), Cube, BiomeColors[i], true));
	}
	RoadISM = MakeISM(TEXT("Roads"), Cube, FLinearColor(0.16f, 0.16f, 0.17f), true);
	WaterISM = MakeISM(TEXT("RiverWater"), Cube, FLinearColor(0.2f, 0.42f, 0.66f), false);
	TrunkISM = MakeISM(TEXT("Trunks"), Cylinder, FLinearColor(0.36f, 0.26f, 0.16f), true);
	CanopyISMs.Add(MakeISM(TEXT("CanopyA"), Cube, FLinearColor(0.2f, 0.42f, 0.18f), false));
	CanopyISMs.Add(MakeISM(TEXT("CanopyB"), Cube, FLinearColor(0.28f, 0.5f, 0.22f), false));
	BushISM = MakeISM(TEXT("Bushes"), Cube, FLinearColor(0.3f, 0.48f, 0.24f), false);
}

UInstancedStaticMeshComponent* ABloodWorldLoader::MakeISM(const FName& Name, UStaticMesh* Mesh, const FLinearColor& Color, bool bCollide)
{
	UInstancedStaticMeshComponent* ISM = CreateDefaultSubobject<UInstancedStaticMeshComponent>(Name);
	ISM->SetupAttachment(Root);
	ISM->SetStaticMesh(Mesh);
	ISM->SetMobility(EComponentMobility::Static);
	ISM->SetCollisionEnabled(bCollide ? ECollisionEnabled::QueryAndPhysics : ECollisionEnabled::NoCollision);
	ISM->SetCastShadow(bCollide);
	ApplyColor(ISM, Color);
	return ISM;
}

void ABloodWorldLoader::ApplyColor(UPrimitiveComponent* Component, const FLinearColor& Color) const
{
	if (!Component)
	{
		return;
	}
	if (const UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial")))
	{
		if (UMaterialInstanceDynamic* MID = Component->CreateDynamicMaterialInstance(0, Base))
		{
			MID->SetVectorParameterValue(TEXT("Color"), Color);
		}
	}
}

int32 ABloodWorldLoader::BiomeIndex(const FString& Biome) const
{
	if (Biome == TEXT("water")) return 0;
	if (Biome == TEXT("forest_floor")) return 2;
	if (Biome == TEXT("rock")) return 3;
	if (Biome == TEXT("urban")) return 4;
	if (Biome == TEXT("farmland")) return 5;
	return 1; // grass
}

bool ABloodWorldLoader::LoadWorldData(FBloodWorldData& OutData) const
{
	FString RelativePath = WorldDataPathOverride;
	if (RelativePath.IsEmpty())
	{
		if (const UBloodGameSettings* Settings = GetDefault<UBloodGameSettings>())
		{
			RelativePath = Settings->BloodWorldDataRelativePath;
		}
	}
	if (RelativePath.IsEmpty())
	{
		RelativePath = TEXT("BloodCore/world.json");
	}
	const FString AbsolutePath = FPaths::IsRelative(RelativePath)
		? FPaths::Combine(FPaths::ProjectContentDir(), RelativePath)
		: RelativePath;

	FString Error;
	if (!FBloodWorldData::LoadFromFile(AbsolutePath, OutData, Error))
	{
		UE_LOG(LogBloodWorld, Error, TEXT("BloodCore world data unavailable: %s (run the BloodCore reference generator: node BloodCore/reference-generator/src/cli.mjs)"), *Error);
		return false;
	}
	return true;
}

void ABloodWorldLoader::BeginPlay()
{
	Super::BeginPlay();
	FBloodWorldData Data;
	if (!LoadWorldData(Data))
	{
		// Honest degraded fallback: a single ground pad + player start so the project still boots
		// in the editor and the missing-data error above is visible. Game remains playable (on foot).
		PlayerSpawnLocationUE = FVector(0.0f, 0.0f, 120.0f);
		if (AStaticMeshActor* Pad = GetWorld()->SpawnActor<AStaticMeshActor>(AStaticMeshActor::StaticClass(), FVector(0.0f, 0.0f, -25.0f)))
		{
			Pad->SetActorScale3D(FVector(120.0f, 120.0f, 0.5f));
			if (const UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")))
			{
				Pad->GetStaticMeshComponent()->SetStaticMesh(Cube);
			}
		}
		bWorldBuilt = true;
		return;
	}
	LoadedData = Data;
	bWorldBuilt = BuildWorld(Data);
}

FLinearColor ABloodWorldLoader::BuildingColor(const FBloodBuildingData& Building) const
{
	const uint32 Hash = (uint32)Building.Id.Hash() + (uint32)Building.HeightM;
	const float Jitter = 0.85f + (Hash % 30) / 100.0f;
	if (Building.Kind == TEXT("commercial")) return FLinearColor(0.42f * Jitter, 0.52f * Jitter, 0.66f * Jitter);
	if (Building.Kind == TEXT("shop")) return FLinearColor(0.75f * Jitter, 0.6f * Jitter, 0.3f * Jitter);
	if (Building.Kind == TEXT("petrol")) return FLinearColor(0.85f, 0.85f, 0.88f);
	if (Building.Kind == TEXT("house")) return FLinearColor(0.72f * Jitter, 0.62f * Jitter, 0.5f * Jitter);
	if (Building.Kind == TEXT("market")) return FLinearColor(0.8f * Jitter, 0.72f * Jitter, 0.42f * Jitter);
	if (Building.Kind == TEXT("barn")) return FLinearColor(0.55f * Jitter, 0.3f * Jitter, 0.24f * Jitter);
	return FLinearColor(0.66f * Jitter, 0.63f * Jitter, 0.58f * Jitter); // residential
}

void ABloodWorldLoader::AddSegmentInstance(UInstancedStaticMeshComponent* ISM, const FVector& From, const FVector& To, float WidthM, float ZTopCm, float ThicknessCm)
{
	const FVector Delta = To - From;
	const float LengthCm = Delta.Size2D();
	if (LengthCm < 1.0f || !ISM)
	{
		return;
	}
	const FVector Mid = (From + To) * 0.5f;
	const float YawDeg = FMath::RadiansToDegrees(FMath::Atan2(Delta.Y, Delta.X));
	const FTransform Transform(FRotator(0.0f, YawDeg, 0.0f), FVector(Mid.X, Mid.Y, ZTopCm - ThicknessCm * 0.5f),
		FVector(LengthCm / 100.0f, WidthM, ThicknessCm / 100.0f));
	ISM->AddInstance(Transform);
}

bool ABloodWorldLoader::BuildWorld(const FBloodWorldData& Data)
{
	UWorld* World = GetWorld();
	if (!World)
	{
		return false;
	}
	const UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));

	// Environment first so NPC routines can find it.
	bool bHasEnv = false;
	for (TActorIterator<ABloodEnvironmentController> It(World); It; ++It) { bHasEnv = true; break; }
	if (!bHasEnv)
	{
		World->SpawnActor<ABloodEnvironmentController>(ABloodEnvironmentController::StaticClass(), FVector::ZeroVector);
	}

	// Ground cells (one ISM per biome).
	const int32 Cells = Data.Cells;
	for (int32 CZ = 0; CZ < Cells; ++CZ)
	{
		for (int32 CX = 0; CX < Cells; ++CX)
		{
			const int32 Index = CZ * Cells + CX;
			if (Index >= Data.ElevationM.Num())
			{
				continue;
			}
			const float X = (CX + 0.5f) * Data.CellM * 100.0f;
			const float Y = (CZ + 0.5f) * Data.CellM * 100.0f;
			const float TopCm = Data.ElevationM[Index] * 100.0f;
			const FString Biome = Index < Data.Biomes.Num() ? Data.Biomes[Index] : TEXT("grass");
			UInstancedStaticMeshComponent* ISM = GroundISMs[BiomeIndex(Biome)];
			const FTransform Transform(FRotator::ZeroRotator, FVector(X, Y, TopCm - 50.0f), FVector(Data.CellM, Data.CellM, 1.0f));
			ISM->AddInstance(Transform);
		}
	}

	// River: water slabs + swim volumes per segment.
	for (int32 i = 0; i + 1 < Data.RiverPointsM.Num(); ++i)
	{
		const FVector From = FBloodWorldData::ToUE(Data.RiverPointsM[i]);
		const FVector To = FBloodWorldData::ToUE(Data.RiverPointsM[i + 1]);
		AddSegmentInstance(WaterISM, From, To, Data.RiverWidthM, -40.0f, 60.0f);

		ABloodWaterVolume* Volume = World->SpawnActor<ABloodWaterVolume>(ABloodWaterVolume::StaticClass(), (From + To) * 0.5f + FVector(0.0f, 0.0f, 60.0f));
		if (Volume)
		{
			const float YawDeg = FMath::RadiansToDegrees(FMath::Atan2(To.Y - From.Y, To.X - From.X));
			Volume->SetActorRotation(FRotator(0.0f, YawDeg, 0.0f));
			const float LengthCm = FVector::Dist2D(From, To);
			Volume->VolumeBox->SetBoxExtent(FVector(LengthCm * 0.55f, Data.RiverWidthM * 100.0f * 0.7f, 260.0f));
		}
	}
	WaterISM->SetCollisionEnabled(ECollisionEnabled::NoCollision);

	// Roads (+ bridge decks where flagged).
	for (const FBloodRoadData& Road : Data.Roads)
	{
		const float WidthM = Road.Kind == TEXT("highway") ? 14.0f : (Road.Kind == TEXT("city_grid") ? 9.0f : 7.0f);
		for (int32 i = 0; i + 1 < Road.PointsM.Num(); ++i)
		{
			const bool bBridge = Road.Bridges.Contains(i);
			const FVector From = FBloodWorldData::ToUE(Road.PointsM[i], Data.GroundZAt(Road.PointsM[i]) + (bBridge ? 260.0f : 10.0f));
			const FVector To = FBloodWorldData::ToUE(Road.PointsM[i + 1], Data.GroundZAt(Road.PointsM[i + 1]) + (bBridge ? 260.0f : 10.0f));
			const float ZTop = bBridge ? FMath::Max(From.Z, To.Z) : (From.Z + To.Z) * 0.5f;
			AddSegmentInstance(RoadISM, From, To, WidthM, ZTop, bBridge ? 120.0f : 18.0f);
		}
	}

	// Buildings.
	for (const FBloodBuildingData& Building : Data.Buildings)
	{
		const FVector Loc = FBloodWorldData::ToUE(Building.PosM, Data.GroundZAt(Building.PosM) + Building.HeightM * 50.0f);
		AStaticMeshActor* Actor = World->SpawnActor<AStaticMeshActor>(AStaticMeshActor::StaticClass(), Loc, FRotator(0.0f, Building.RotDeg, 0.0f));
		if (!Actor)
		{
			continue;
		}
		Actor->SetActorLabel(Building.Id);
		UStaticMeshComponent* MeshComp = Actor->GetStaticMeshComponent();
		MeshComp->SetStaticMesh(Cube);
		MeshComp->SetMobility(EComponentMobility::Static);
		Actor->SetActorScale3D(FVector(Building.SizeM.X, Building.SizeM.Y, Building.HeightM));
		ApplyColor(MeshComp, BuildingColor(Building));

		if (Building.Kind == TEXT("shop"))
		{
			const FVector KioskLoc = FBloodWorldData::ToUE(Building.PosM + FVector2D(0.0f, -(Building.SizeM.Y * 0.5f + 6.0f)), Data.GroundZAt(Building.PosM) + 130.0f);
			World->SpawnActor<ABloodShopKiosk>(ABloodShopKiosk::StaticClass(), KioskLoc);
		}
		if (Building.Kind == TEXT("petrol"))
		{
			const FVector PumpLoc = FBloodWorldData::ToUE(Building.PosM + FVector2D(0.0f, -(Building.SizeM.Y * 0.5f + 8.0f)), Data.GroundZAt(Building.PosM) + 90.0f);
			World->SpawnActor<ABloodPetrolPump>(ABloodPetrolPump::StaticClass(), PumpLoc);
		}
	}

	// Vegetation (instanced; seeded positions from BloodCore).
	for (const FBloodVegetationData& Veg : Data.Vegetation)
	{
		const float GroundZ = Data.GroundZAt(Veg.PosM);
		const FVector Base = FBloodWorldData::ToUE(Veg.PosM, GroundZ);
		if (Veg.Kind == TEXT("bush"))
		{
			const FTransform T(FRotator(0.0f, FMath::FRandRange(0.0f, 180.0f), 0.0f), Base + FVector(0.0f, 0.0f, 60.0f * Veg.Scale), FVector(1.6f * Veg.Scale, 1.6f * Veg.Scale, 1.2f * Veg.Scale));
			BushISM->AddInstance(T);
			continue;
		}
		const FTransform TrunkT(FRotator::ZeroRotator, Base + FVector(0.0f, 0.0f, 200.0f * Veg.Scale), FVector(0.35f, 0.35f, 4.0f * Veg.Scale));
		TrunkISM->AddInstance(TrunkT);
		UInstancedStaticMeshComponent* Canopy = CanopyISMs[FMath::RandHelper(CanopyISMs.Num())];
		const FTransform CanopyT(FRotator(0.0f, FMath::FRandRange(0.0f, 180.0f), 0.0f), Base + FVector(0.0f, 0.0f, 540.0f * Veg.Scale),
			FVector(3.4f * Veg.Scale, 3.4f * Veg.Scale, 4.6f * Veg.Scale));
		Canopy->AddInstance(CanopyT);
	}

	// Vehicles (deferred spawn so kind sizing applies in BeginPlay).
	for (const FBloodVehicleSpawnData& Spawn : Data.Vehicles)
	{
		const FVector Loc = FBloodWorldData::ToUE(Spawn.PosM, Data.GroundZAt(Spawn.PosM) + 40.0f);
		const FTransform Transform(FRotator(0.0f, Spawn.RotDeg, 0.0f), Loc, FVector::OneVector);
		if (ABloodVehiclePawn* Vehicle = World->SpawnActorDeferred<ABloodVehiclePawn>(ABloodVehiclePawn::StaticClass(), Transform))
		{
			Vehicle->VehicleKind = Spawn.Kind == TEXT("motorcycle") ? EBloodVehicleKind::Motorcycle : EBloodVehicleKind::Car;
			Vehicle->FinishSpawning(Transform);
		}
	}

	// NPCs + wildlife.
	auto SpawnNPC = [this, World](const FString& RoleString, const FVector2D& PosM) {
		const FVector Loc = FBloodWorldData::ToUE(PosM, Data.GroundZAt(PosM) + 95.0f);
		const FTransform Transform(FRotator(0.0f, FMath::FRandRange(0.0f, 360.0f), 0.0f), Loc, FVector::OneVector);
		if (ABloodNPCCharacter* NPC = World->SpawnActorDeferred<ABloodNPCCharacter>(ABloodNPCCharacter::StaticClass(), Transform))
		{
			NPC->Role = ABloodNPCCharacter::RoleFromString(RoleString);
			if (NPC->Role == EBloodNPCRole::MarketGuide)
			{
				NPC->DialogueLines = {
					FText::FromString(TEXT("Welcome to the village! I'm your guide - the yellow beacon marks my market square.")),
					FText::FromString(TEXT("Your first job: grab the car in the city and bring it to the petrol station on the highway.")),
					FText::FromString(TEXT("After that, the forest river bend north of here is worth the walk. Mind the deer.")),
				};
				NPC->SpeakerName = FText::FromString(TEXT("Village Guide"));
			}
			NPC->FinishSpawning(Transform);
		}
	};
	for (const FBloodNPCSpawnData& Spawn : Data.NPCs)
	{
		SpawnNPC(Spawn.Role, Spawn.PosM);
	}
	for (const FVector2D& Point : Data.Wildlife)
	{
		SpawnNPC(TEXT("wildlife"), Point);
	}

	// Pickups.
	for (const FBloodPickupSpawnData& Spawn : Data.Pickups)
	{
		const FVector Loc = FBloodWorldData::ToUE(Spawn.PosM, Data.GroundZAt(Spawn.PosM) + 80.0f);
		const FTransform Transform(FRotator::ZeroRotator, Loc, FVector::OneVector);
		if (ABloodPickup* Pickup = World->SpawnActorDeferred<ABloodPickup>(ABloodPickup::StaticClass(), Transform))
		{
			Pickup->PickupKind = Spawn.Kind;
			Pickup->FinishSpawning(Transform);
		}
	}

	// Player start (only if the level has none).
	bool bHasPlayerStart = false;
	for (TActorIterator<APlayerStart> It(World); It; ++It) { bHasPlayerStart = true; break; }
	PlayerSpawnLocationUE = FBloodWorldData::ToUE(Data.PlayerSpawnM, Data.GroundZAt(Data.PlayerSpawnM) + 120.0f);
	if (!bHasPlayerStart)
	{
		World->SpawnActor<APlayerStart>(APlayerStart::StaticClass(), PlayerSpawnLocationUE, FRotator(0.0f, 90.0f, 0.0f));
	}

	// Mission checkpoints + manager.
	ABloodMissionManager* Manager = World->SpawnActor<ABloodMissionManager>(ABloodMissionManager::StaticClass(), FVector::ZeroVector);
	TArray<AActor*> CheckpointActors;
	for (const FBloodMissionData& Mission : Data.Missions)
	{
		const FVector Loc = FBloodWorldData::ToUE(Mission.ObjectiveM, Data.GroundZAt(Mission.ObjectiveM) + 150.0f);
		const FTransform Transform(FRotator::ZeroRotator, Loc, FVector::OneVector);
		if (ABloodCheckpoint* Checkpoint = World->SpawnActorDeferred<ABloodCheckpoint>(ABloodCheckpoint::StaticClass(), Transform))
		{
			Checkpoint->SetMissionId(Mission.Id);
			Checkpoint->FinishSpawning(Transform);
			CheckpointActors.Add(Checkpoint);
		}
	}
	if (Manager)
	{
		Manager->Configure(Data.Missions, CheckpointActors);
	}

	UE_LOG(LogBloodWorld, Log, TEXT("World built from BloodCore data: %d buildings, %d veg, %d npcs, %d wildlife, %d pickups"),
		Data.Buildings.Num(), Data.Vegetation.Num(), Data.NPCs.Num(), Data.Wildlife.Num(), Data.Pickups.Num());
	return true;
}
