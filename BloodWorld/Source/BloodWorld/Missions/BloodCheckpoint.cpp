// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "Missions/BloodCheckpoint.h"
#include "Missions/BloodMissionManager.h"
#include "Player/BloodPlayerCharacter.h"
#include "Components/BoxComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"

ABloodCheckpoint::ABloodCheckpoint()
{
	PrimaryActorTick.bCanEverTick = false;

	TriggerBox = CreateDefaultSubobject<UBoxComponent>(TEXT("TriggerBox"));
	SetRootComponent(TriggerBox);
	TriggerBox->InitBoxExtent(FVector(350.0f, 350.0f, 250.0f));
	TriggerBox->SetCollisionProfileName(TEXT("Trigger"));
	TriggerBox->SetGenerateOverlapEvents(true);

	BeaconMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BeaconMesh"));
	BeaconMesh->SetupAttachment(TriggerBox);
	BeaconMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	BeaconMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 500.0f));
	BeaconMesh->SetRelativeScale3D(FVector(0.35f, 0.35f, 8.0f));
	if (const UStaticMesh* Cylinder = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder")))
	{
		BeaconMesh->SetStaticMesh(Cylinder);
	}

	BeaconLight = CreateDefaultSubobject<UPointLightComponent>(TEXT("BeaconLight"));
	BeaconLight->SetupAttachment(TriggerBox);
	BeaconLight->SetRelativeLocation(FVector(0.0f, 0.0f, 300.0f));
	BeaconLight->SetIntensity(0.0f);
	BeaconLight->SetAttenuationRadius(900.0f);
	BeaconLight->SetLightColor(FLinearColor(1.0f, 0.75f, 0.25f));
}

void ABloodCheckpoint::BeginPlay()
{
	Super::BeginPlay();
	TriggerBox->OnComponentBeginOverlap.AddDynamic(this, &ABloodCheckpoint::OnTriggerBeginOverlap);
	SetBeaconActive(false);
}

void ABloodCheckpoint::SetBeaconActive(bool bActive)
{
	if (BeaconMesh)
	{
		BeaconMesh->SetVisibility(bActive);
	}
	if (BeaconLight)
	{
		BeaconLight->SetIntensity(bActive ? 3000.0f : 0.0f);
	}
}

void ABloodCheckpoint::OnTriggerBeginOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult)
{
	if (!Cast<ABloodPlayerCharacter>(OtherActor))
	{
		return;
	}
	if (!GetWorld())
	{
		return;
	}
	for (TActorIterator<ABloodMissionManager> It(GetWorld()); It; ++It)
	{
		It->NotifyObjectiveReached(MissionId, OtherActor);
		break;
	}
}
