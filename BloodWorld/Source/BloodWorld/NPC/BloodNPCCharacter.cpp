// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "NPC/BloodNPCCharacter.h"
#include "BloodWorld.h"
#include "AI/BloodSteeringComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Kismet/GameplayStatics.h"
#include "NavigationSystem.h"
#include "Environment/BloodEnvironmentController.h"

ABloodNPCCharacter::ABloodNPCCharacter()
{
	PrimaryActorTick.bCanEverTick = true;
	GetCapsuleComponent()->InitCapsuleSize(38.0f, 88.0f);

	UCharacterMovementComponent* Move = GetCharacterMovement();
	Move->MaxWalkSpeed = 155.0f;
	Move->bOrientRotationToMovement = true;
	Move->RotationRate = FRotator(0.0f, 360.0f, 0.0f);
	bUseControllerRotationYaw = false;

	BodyMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BodyMesh"));
	BodyMesh->SetupAttachment(GetCapsuleComponent());
	BodyMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	BodyMesh->SetRelativeScale3D(FVector(0.58f, 0.58f, 1.76f));
	if (UStaticMesh* Cylinder = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder")))
	{
		BodyMesh->SetStaticMesh(Cylinder);
	}
	if (USkeletalMeshComponent* Skeletal = GetMesh())
	{
		Skeletal->SetVisibility(false);
		Skeletal->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	}

	Steering = CreateDefaultSubobject<UBloodSteeringComponent>(TEXT("Steering"));
}

EBloodNPCRole ABloodNPCCharacter::RoleFromString(const FString& RoleString)
{
	if (RoleString.Equals(TEXT("shopkeeper"), ESearchCase::IgnoreCase)) return EBloodNPCRole::Shopkeeper;
	if (RoleString.Equals(TEXT("villager"), ESearchCase::IgnoreCase)) return EBloodNPCRole::Villager;
	if (RoleString.Equals(TEXT("market_guide"), ESearchCase::IgnoreCase)) return EBloodNPCRole::MarketGuide;
	if (RoleString.Equals(TEXT("wildlife"), ESearchCase::IgnoreCase)) return EBloodNPCRole::Wildlife;
	return EBloodNPCRole::Pedestrian;
}

FText ABloodNPCCharacter::RoleDisplayName() const
{
	switch (Role)
	{
	case EBloodNPCRole::Shopkeeper: return FText::FromString(TEXT("Shopkeeper"));
	case EBloodNPCRole::Villager: return FText::FromString(TEXT("Villager"));
	case EBloodNPCRole::MarketGuide: return FText::FromString(TEXT("Village Guide"));
	case EBloodNPCRole::Wildlife: return FText::FromString(TEXT("Deer"));
	default: return FText::FromString(TEXT("Pedestrian"));
	}
}

void ABloodNPCCharacter::SetRole(EBloodNPCRole NewRole)
{
	Role = NewRole;
	UCharacterMovementComponent* Move = GetCharacterMovement();
	switch (Role)
	{
	case EBloodNPCRole::Pedestrian: WanderRadius = 1200.0f; Move->MaxWalkSpeed = 165.0f; break;
	case EBloodNPCRole::Shopkeeper: WanderRadius = 280.0f; Move->MaxWalkSpeed = 120.0f; break;
	case EBloodNPCRole::Villager: WanderRadius = 950.0f; Move->MaxWalkSpeed = 145.0f; break;
	case EBloodNPCRole::MarketGuide: WanderRadius = 420.0f; Move->MaxWalkSpeed = 150.0f; break;
	case EBloodNPCRole::Wildlife: WanderRadius = 2200.0f; Move->MaxWalkSpeed = 190.0f; IdleChance = 0.6f; break;
	}
	ApplyRoleVisuals();
}

void ABloodNPCCharacter::ApplyRoleVisuals()
{
	if (!BodyMesh)
	{
		return;
	}
	FLinearColor Color = FLinearColor(0.45f, 0.45f, 0.5f);
	switch (Role)
	{
	case EBloodNPCRole::Shopkeeper: Color = FLinearColor(0.75f, 0.55f, 0.2f); break;
	case EBloodNPCRole::Villager: Color = FLinearColor(0.3f, 0.55f, 0.3f); break;
	case EBloodNPCRole::MarketGuide: Color = FLinearColor(0.2f, 0.45f, 0.8f); break;
	case EBloodNPCRole::Wildlife: Color = FLinearColor(0.42f, 0.3f, 0.18f); break;
	default: Color = FLinearColor::FromSRGBColor(FColor::MakeRandomSeededColor((int32)GetUniqueID())); break;
	}
	if (UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial")))
	{
		UMaterialInstanceDynamic* MID = BodyMesh->CreateDynamicMaterialInstance(0, Base);
		if (MID)
		{
			MID->SetVectorParameterValue(TEXT("Color"), Color);
		}
	}
	if (Role == EBloodNPCRole::Wildlife)
	{
		BodyMesh->SetRelativeScale3D(FVector(0.9f, 0.55f, 1.05f));
	}
}

void ABloodNPCCharacter::BeginPlay()
{
	Super::BeginPlay();
	HomeLocation = GetActorLocation();
	SetRole(Role);
	CachedPlayer = UGameplayStatics::GetPlayerCharacter(this, 0);
	UE_LOG(LogBloodWorld, Log, TEXT("NPC spawned role=%d at %s"), (int32)Role, *HomeLocation.ToString());
}

float ABloodNPCCharacter::GetWorldHour() const
{
	if (ABloodEnvironmentController* Env = Cast<ABloodEnvironmentController>(CachedEnvironment.Get()))
	{
		return Env->GetWorldHour();
	}
	return 12.0f;
}

bool ABloodNPCCharacter::PickWanderTarget(FVector& OutPoint) const
{
	if (UNavigationSystemV1* Nav = FNavigationSystem::GetCurrent<UNavigationSystemV1>(this))
	{
		FVector NavPoint = FVector::ZeroVector;
		if (Nav->GetRandomReachablePointInRadius(HomeLocation, WanderRadius, NavPoint))
		{
			OutPoint = NavPoint;
			return true;
		}
	}
	// Fallback (no navmesh in Alpha test level): random point on the ground around home.
	const float Angle = FMath::FRandRange(0.0f, 2.0f * PI);
	const float Radius = FMath::FRandRange(0.0f, WanderRadius);
	const FVector Candidate = HomeLocation + FVector(FMath::Cos(Angle) * Radius, FMath::Sin(Angle) * Radius, 0.0f);
	FHitResult Hit;
	FCollisionQueryParams Params(TEXT("BloodNPCGround"), false, this);
	if (GetWorld() && GetWorld()->LineTraceSingleByChannel(Hit, Candidate + FVector(0.0f, 0.0f, 400.0f), Candidate - FVector(0.0f, 0.0f, 600.0f), ECC_WorldStatic, Params))
	{
		OutPoint = Hit.ImpactPoint;
		return true;
	}
	return false;
}

void ABloodNPCCharacter::DecideNextBehavior()
{
	const float Hour = GetWorldHour();
	const bool bDaytime = Hour >= 7.0f && Hour < 19.0f;

	// Daily routines (Alpha): night -> home; shopkeepers keep shop hours; wildlife grazes.
	if (Role == EBloodNPCRole::Villager && !bDaytime)
	{
		Behavior = EBehavior::GoHome;
		CurrentTarget = HomeLocation;
		return;
	}
	if (Role == EBloodNPCRole::Shopkeeper)
	{
		const bool bShopOpen = Hour >= 8.0f && Hour < 19.0f;
		if (!bShopOpen)
		{
			Behavior = EBehavior::GoHome;
			CurrentTarget = HomeLocation;
			return;
		}
	}
	if (Role == EBloodNPCRole::MarketGuide && !bDaytime)
	{
		Behavior = EBehavior::GoHome;
		CurrentTarget = HomeLocation;
		return;
	}

	if (FMath::FRandRange(0.0f, 1.0f) < IdleChance)
	{
		Behavior = EBehavior::Idle;
		DecisionTimer = FMath::FRandRange(1.5f, 5.0f);
		return;
	}
	FVector Point;
	if (PickWanderTarget(Point))
	{
		CurrentTarget = Point;
		Behavior = EBehavior::Wander;
	}
	else
	{
		Behavior = EBehavior::Idle;
		DecisionTimer = 2.0f;
	}
}

void ABloodNPCCharacter::ApplySteering()
{
	if (!Steering || Behavior == EBehavior::Idle)
	{
		return;
	}
	UCharacterMovementComponent* Move = GetCharacterMovement();
	if (!Move)
	{
		return;
	}
	const float MaxSpeed = FMath::Max(Move->MaxWalkSpeed, 1.0f);
	const float Multiplier = Behavior == EBehavior::Flee ? 1.6f : 1.0f;
	const FVector Desired = Steering->ArriveVelocity(CurrentTarget, MaxSpeed * Multiplier, 260.0f);
	if (Desired.IsNearlyZero())
	{
		return;
	}
	const float Scale = FMath::Clamp(Desired.Size() / MaxSpeed, 0.0f, 1.0f);
	AddMovementInput(Desired.GetSafeNormal(), Scale);
}

void ABloodNPCCharacter::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (DeltaSeconds <= 0.0f)
	{
		return;
	}

	// Slow loop (1 Hz): cache refresh, LOD tick interval, threat scan.
	SlowTimer -= DeltaSeconds;
	float DistanceToPlayer = 0.0f;
	AActor* PlayerActor = CachedPlayer.Get();
	if (SlowTimer <= 0.0f)
	{
		SlowTimer = 1.0f;
		if (!PlayerActor)
		{
			PlayerActor = UGameplayStatics::GetPlayerCharacter(this, 0);
			CachedPlayer = PlayerActor;
		}
		if (!CachedEnvironment.IsValid() && GetWorld())
		{
			for (TActorIterator<ABloodEnvironmentController> It(GetWorld()); It; ++It)
			{
				CachedEnvironment = *It;
				break;
			}
		}
		if (PlayerActor)
		{
			DistanceToPlayer = FVector::Dist(GetActorLocation(), PlayerActor->GetActorLocation());
			SetActorTickInterval(DistanceToPlayer > 6000.0f ? 1.0f : (DistanceToPlayer > 2500.0f ? 0.25f : 0.0f));
		}
		// Reactions: sprinting player nearby, or fast vehicle on the player, startles NPCs/wildlife.
		if (PlayerActor)
		{
			const APawn* PlayerPawn = Cast<APawn>(PlayerActor);
			const float PlayerSpeed = PlayerPawn ? PlayerPawn->GetVelocity().Size() : 0.0f;
			const bool bVehicleThreat = PlayerSpeed > 2200.0f && DistanceToPlayer < 1400.0f;
			bPlayerSpottedSprint = (PlayerSpeed > 520.0f && PlayerSpeed < 2200.0f && DistanceToPlayer < 800.0f) || bVehicleThreat;
			if (bPlayerSpottedSprint && Behavior != EBehavior::Flee)
			{
				Behavior = EBehavior::Flee;
				FleeTimer = 2.5f;
				CurrentTarget = GetActorLocation() + (GetActorLocation() - PlayerActor->GetActorLocation()).GetSafeNormal2D() * 1200.0f;
			}
		}
	}
	else if (PlayerActor)
	{
		DistanceToPlayer = FVector::Dist(GetActorLocation(), PlayerActor->GetActorLocation());
	}

	if (DistanceToPlayer > 12000.0f)
	{
		return; // far LOD: hold position, save CPU (spec: avoid expensive distant-NPC processing)
	}

	FleeTimer -= DeltaSeconds;
	if (FleeTimer <= 0.0f && Behavior == EBehavior::Flee)
	{
		Behavior = EBehavior::Idle;
		DecisionTimer = 0.0f;
	}

	DecisionTimer -= DeltaSeconds;
	if (DecisionTimer <= 0.0f)
	{
		DecideNextBehavior();
		DecisionTimer = FMath::FRandRange(2.5f, 6.0f);
	}
	if (Behavior == EBehavior::Wander || Behavior == EBehavior::GoHome || Behavior == EBehavior::Flee)
	{
		if (FVector::Dist2D(GetActorLocation(), CurrentTarget) < 180.0f)
		{
			Behavior = EBehavior::Idle;
			DecisionTimer = FMath::FRandRange(1.0f, 4.0f);
		}
	}
	ApplySteering();
}

void ABloodNPCCharacter::Interact_Implementation(AActor* Interactor)
{
	if (Role == EBloodNPCRole::Wildlife)
	{
		return;
	}
	FText Line;
	if (DialogueLines.Num() > 0)
	{
		Line = DialogueLines[DialogueIndex % DialogueLines.Num()];
		++DialogueIndex;
	}
	else
	{
		switch (Role)
		{
		case EBloodNPCRole::Shopkeeper: Line = FText::FromString(TEXT("Welcome! Petrol and snacks are through the hatch - the machine does the selling.")); break;
		case EBloodNPCRole::MarketGuide: Line = FText::FromString(TEXT("Follow the rural road east for the highway, north for the forest river bend.")); break;
		case EBloodNPCRole::Villager: Line = FText::FromString(TEXT("Mind the deer in the forest at dusk. Beautiful animals, terrible drivers.")); break;
		default: Line = FText::FromString(TEXT("Nice day for a walk around BLOODWORLD.")); break;
		}
	}
	const FText Speaker = SpeakerName.IsEmpty() ? RoleDisplayName() : SpeakerName;
	OnDialogue.Broadcast(Speaker, Line);
}

FText ABloodNPCCharacter::GetInteractionPrompt_Implementation()
{
	if (Role == EBloodNPCRole::Wildlife)
	{
		return FText::GetEmpty();
	}
	return FText::FromString(TEXT("E - Talk"));
}
