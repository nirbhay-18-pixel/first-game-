// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "Vehicles/BloodVehiclePawn.h"
#include "BloodWorld.h"
#include "Player/BloodPlayerCharacter.h"
#include "Camera/BloodCameraRig.h"
#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/AudioComponent.h"
#include "GameFramework/PlayerController.h"
#include "Camera/CameraComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "InputAction.h"
#include "InputMappingContext.h"
#include "UObject/Package.h"

ABloodVehiclePawn::ABloodVehiclePawn()
{
	PrimaryActorTick.bCanEverTick = true;

	VehicleRoot = CreateDefaultSubobject<USceneComponent>(TEXT("VehicleRoot"));
	SetRootComponent(VehicleRoot);
	VehicleRoot->SetMobility(EComponentMobility::Movable);

	BodyCollision = CreateDefaultSubobject<UBoxComponent>(TEXT("BodyCollision"));
	BodyCollision->SetupAttachment(VehicleRoot);
	BodyCollision->InitBoxExtent(FVector(220.0f, 90.0f, 70.0f));
	BodyCollision->SetCollisionProfileName(TEXT("BlockAllDynamic"));
	BodyCollision->SetRelativeLocation(FVector(0.0f, 0.0f, 75.0f));

	BodyMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BodyMesh"));
	BodyMesh->SetupAttachment(VehicleRoot);
	BodyMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	BodyMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 85.0f));
	if (UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")))
	{
		BodyMesh->SetStaticMesh(Cube);
	}
	BodyMesh->SetRelativeScale3D(FVector(4.4f, 1.8f, 1.1f));

	CabinMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("CabinMesh"));
	CabinMesh->SetupAttachment(VehicleRoot);
	CabinMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	CabinMesh->SetRelativeLocation(FVector(-20.0f, 0.0f, 160.0f));
	if (UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")))
	{
		CabinMesh->SetStaticMesh(Cube);
	}
	CabinMesh->SetRelativeScale3D(FVector(2.2f, 1.6f, 0.9f));

	UStaticMesh* Cylinder = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	const FVector WheelOffsets[4] = {
		FVector(150.0f, 95.0f, 35.0f), FVector(150.0f, -95.0f, 35.0f),
		FVector(-150.0f, 95.0f, 35.0f), FVector(-150.0f, -95.0f, 35.0f)};
	for (int32 i = 0; i < 4; ++i)
	{
		UStaticMeshComponent* Wheel = CreateDefaultSubobject<UStaticMeshComponent>(FName(*FString::Printf(TEXT("Wheel%d"), i)));
		Wheel->SetupAttachment(VehicleRoot);
		Wheel->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Wheel->SetStaticMesh(Cylinder);
		Wheel->SetRelativeLocation(WheelOffsets[i]);
		Wheel->SetRelativeScale3D(FVector(0.7f, 0.5f, 0.7f));
		WheelMeshes.Add(Wheel);
	}

	CameraBoom = CreateDefaultSubobject<UBloodCameraRig>(TEXT("CameraBoom"));
	CameraBoom->SetupAttachment(VehicleRoot);
	CameraBoom->TargetArmLength = 720.0f;
	CameraBoom->TargetArmLengthValue = 720.0f;
	CameraBoom->SetRelativeLocation(FVector(0.0f, 0.0f, 220.0f));

	VehicleCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("VehicleCamera"));
	VehicleCamera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);
	VehicleCamera->bUsePawnControlRotation = false;

	EngineAudio = CreateDefaultSubobject<UAudioComponent>(TEXT("EngineAudio"));
	EngineAudio->SetupAttachment(VehicleRoot);
	EngineAudio->bAutoActivate = false;
}

void ABloodVehiclePawn::BeginPlay()
{
	Super::BeginPlay();
	HeadingDeg = GetActorRotation().Yaw;
	if (EngineSound && EngineAudio)
	{
		EngineAudio->SetSound(EngineSound);
	}
	if (VehicleKind == EBloodVehicleKind::Motorcycle)
	{
		MaxForwardSpeed = 7200.0f;
		Acceleration = 2100.0f;
		BodyCollision->SetBoxExtent(FVector(120.0f, 35.0f, 60.0f));
		BodyMesh->SetRelativeScale3D(FVector(2.4f, 0.5f, 1.1f));
		CabinMesh->SetRelativeScale3D(FVector(0.8f, 0.4f, 0.8f));
		CabinMesh->SetRelativeLocation(FVector(30.0f, 0.0f, 150.0f));
		WheelRadius = 30.0f;
	}
	UE_LOG(LogBloodWorld, Log, TEXT("Vehicle ready: kind=%d speed=%.0f at %s"),
		(int32)VehicleKind, MaxForwardSpeed, *GetActorLocation().ToString());
}

void ABloodVehiclePawn::CreateInputAssets()
{
	if (DriveMappingContext)
	{
		return;
	}
	UPackage* TransientPackage = GetTransientPackage();
	auto MakeAction = [this, TransientPackage](const TCHAR* Name, EInputActionValueType Type) {
		UInputAction* Action = NewObject<UInputAction>(TransientPackage, Name);
		Action->ValueType = Type;
		Action->ActionDescription = FText::FromString(Name);
		DriveActions.Add(Action);
		return Action;
	};
	auto MapKey = [this](UInputAction* Action, const FKey& Key) {
		if (Action && DriveMappingContext)
		{
			DriveMappingContext->MapKey(Action, Key);
		}
	};

	UInputAction* Gas = MakeAction(TEXT("IA_Gas"), EInputActionValueType::Boolean);
	UInputAction* Reverse = MakeAction(TEXT("IA_Reverse"), EInputActionValueType::Boolean);
	UInputAction* SteerLeft = MakeAction(TEXT("IA_SteerLeft"), EInputActionValueType::Boolean);
	UInputAction* SteerRight = MakeAction(TEXT("IA_SteerRight"), EInputActionValueType::Boolean);
	UInputAction* Brake = MakeAction(TEXT("IA_Brake"), EInputActionValueType::Boolean);
	UInputAction* Exit = MakeAction(TEXT("IA_ExitVehicle"), EInputActionValueType::Boolean);
	UInputAction* Zoom = MakeAction(TEXT("IA_VehicleZoom"), EInputActionValueType::Axis1D);

	DriveMappingContext = NewObject<UInputMappingContext>(TransientPackage, TEXT("IMC_BloodVehicle"));
	MapKey(Gas, EKeys::W);
	MapKey(Reverse, EKeys::S);
	MapKey(SteerLeft, EKeys::A);
	MapKey(SteerRight, EKeys::D);
	MapKey(Brake, EKeys::SpaceBar);
	MapKey(Exit, EKeys::F);
	MapKey(Zoom, EKeys::MouseWheelAxis);

	FindDriveAction = [this](const TCHAR* Name) {
		for (UInputAction* Action : DriveActions)
		{
			if (Action && Action->GetName() == Name)
			{
				return Action;
			}
		}
		return (UInputAction*)nullptr;
	};
}

bool ABloodVehiclePawn::BindEnhancedInput(UInputComponent* PlayerInputComponent)
{
	UEnhancedInputComponent* Enhanced = Cast<UEnhancedInputComponent>(PlayerInputComponent);
	if (!Enhanced || !DriveMappingContext)
	{
		return false;
	}
	auto Bind = [Enhanced, this](const TCHAR* Name, ETriggerEvent Event, void (ABloodVehiclePawn::*Func)(const FInputActionValue&)) {
		UInputAction* Action = FindDriveAction(Name);
		if (Action)
		{
			Enhanced->BindAction(Action, Event, this, Func);
		}
	};
	Bind(TEXT("IA_Gas"), ETriggerEvent::Started, &ABloodVehiclePawn::InputGasStarted);
	Bind(TEXT("IA_Gas"), ETriggerEvent::Completed, &ABloodVehiclePawn::InputGasCompleted);
	Bind(TEXT("IA_Reverse"), ETriggerEvent::Started, &ABloodVehiclePawn::InputReverseStarted);
	Bind(TEXT("IA_Reverse"), ETriggerEvent::Completed, &ABloodVehiclePawn::InputReverseCompleted);
	Bind(TEXT("IA_SteerLeft"), ETriggerEvent::Started, &ABloodVehiclePawn::InputSteerLeftStarted);
	Bind(TEXT("IA_SteerLeft"), ETriggerEvent::Completed, &ABloodVehiclePawn::InputSteerLeftCompleted);
	Bind(TEXT("IA_SteerRight"), ETriggerEvent::Started, &ABloodVehiclePawn::InputSteerRightStarted);
	Bind(TEXT("IA_SteerRight"), ETriggerEvent::Completed, &ABloodVehiclePawn::InputSteerRightCompleted);
	Bind(TEXT("IA_Brake"), ETriggerEvent::Started, &ABloodVehiclePawn::InputBrakeStarted);
	Bind(TEXT("IA_Brake"), ETriggerEvent::Completed, &ABloodVehiclePawn::InputBrakeCompleted);
	Bind(TEXT("IA_ExitVehicle"), ETriggerEvent::Started, &ABloodVehiclePawn::InputExitStarted);
	Bind(TEXT("IA_VehicleZoom"), ETriggerEvent::Triggered, &ABloodVehiclePawn::InputZoom);

	if (APlayerController* PC = Cast<APlayerController>(GetController()))
	{
		if (ULocalPlayer* LocalPlayer = PC->GetLocalPlayer())
		{
			if (UEnhancedInputLocalPlayerSubsystem* Subsystem = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(LocalPlayer))
			{
				if (ABloodPlayerCharacter* DriverPlayer = CurrentDriver.Get())
				{
					RemovedPlayerContext = DriverPlayer->GetBloodInputContext();
					if (RemovedPlayerContext)
					{
						Subsystem->RemoveMappingContext(RemovedPlayerContext);
					}
				}
				Subsystem->AddMappingContext(DriveMappingContext, 1);
			}
		}
	}
	return true;
}

void ABloodVehiclePawn::BindLegacyInput(UInputComponent* PlayerInputComponent)
{
	UInputComponent& Input = *PlayerInputComponent;
	Input.BindAxis(TEXT("Throttle"), this, &ABloodVehiclePawn::LegacyThrottle);
	Input.BindAxis(TEXT("Steer"), this, &ABloodVehiclePawn::LegacySteer);
	Input.BindAction(TEXT("VehicleBrake"), IE_Pressed, this, &ABloodVehiclePawn::LegacyBrakeStarted);
	Input.BindAction(TEXT("VehicleBrake"), IE_Released, this, &ABloodVehiclePawn::LegacyBrakeCompleted);
	Input.BindAction(TEXT("EnterVehicle"), IE_Pressed, this, &ABloodVehiclePawn::LegacyExit);
	UE_LOG(LogBloodWorld, Warning, TEXT("Vehicle legacy input fallback active."));
}

void ABloodVehiclePawn::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
	Super::SetupPlayerInputComponent(PlayerInputComponent);
	if (!PlayerInputComponent)
	{
		return;
	}
	CreateInputAssets();
	if (!BindEnhancedInput(PlayerInputComponent))
	{
		BindLegacyInput(PlayerInputComponent);
	}
}

void ABloodVehiclePawn::InputZoom(const FInputActionValue& Value)
{
	const float V = Value.Get<float>();
	if (CameraBoom && !FMath::IsNearlyZero(V))
	{
		CameraBoom->ZoomBy(V);
	}
}

void ABloodVehiclePawn::Interact_Implementation(AActor* Interactor)
{
	TryEnterVehicle(Interactor);
}

FText ABloodVehiclePawn::GetInteractionPrompt_Implementation()
{
	if (bWrecked)
	{
		return FText::FromString(TEXT("Vehicle wrecked - needs repair"));
	}
	if (CurrentDriver.IsValid())
	{
		return FText::GetEmpty();
	}
	return FText::FromString(VehicleKind == EBloodVehicleKind::Motorcycle ? TEXT("F - Ride motorcycle") : TEXT("F - Enter car"));
}

bool ABloodVehiclePawn::TryEnterVehicle(AActor* Interactor)
{
	ABloodPlayerCharacter* Player = Cast<ABloodPlayerCharacter>(Interactor);
	if (!Player || bWrecked || CurrentDriver.IsValid())
	{
		return false;
	}
	APlayerController* PC = Cast<APlayerController>(Player->GetController());
	if (!PC)
	{
		return false;
	}
	CurrentDriver = Player;
	Player->SetDrivingState(true);
	PC->Possess(this);
	if (EngineAudio && EngineSound)
	{
		EngineAudio->Play();
	}
	OnVehicleEntered.Broadcast(this);
	UE_LOG(LogBloodWorld, Log, TEXT("Player entered vehicle (kind=%d)"), (int32)VehicleKind);
	return true;
}

void ABloodVehiclePawn::ExitVehicle()
{
	ABloodPlayerCharacter* Player = CurrentDriver.Get();
	if (!Player)
	{
		return;
	}
	APlayerController* PC = Cast<APlayerController>(GetController());
	const FVector DoorOffset = GetActorTransform().TransformPosition(FVector(0.0f, -180.0f, 0.0f));
	const FVector Ground = DoorOffset + FVector(0.0f, 0.0f, 110.0f);
	Player->SetActorLocation(Ground, false, nullptr, ETeleportType::TeleportPhysics);
	Player->SetDrivingState(false);
	if (PC)
	{
		if (RemovedPlayerContext)
		{
			if (ULocalPlayer* LocalPlayer = PC->GetLocalPlayer())
			{
				if (UEnhancedInputLocalPlayerSubsystem* Subsystem = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(LocalPlayer))
				{
					if (!Subsystem->HasMappingContext(RemovedPlayerContext))
					{
						Subsystem->AddMappingContext(RemovedPlayerContext, 0);
					}
				}
			}
			RemovedPlayerContext = nullptr;
		}
		PC->Possess(Player);
	}
	CurrentDriver = nullptr;
	CurrentSpeed = 0.0f;
	if (EngineAudio)
	{
		EngineAudio->Stop();
	}
	UE_LOG(LogBloodWorld, Log, TEXT("Player exited vehicle."));
}

void ABloodVehiclePawn::RepairVehicle(float Amount)
{
	Health = FMath::Clamp(Health + Amount, 0.0f, 100.0f);
	if (Health > 0.0f)
	{
		bWrecked = false;
	}
	OnVehicleHealthChanged.Broadcast(GetHealth01());
}

void ABloodVehiclePawn::SetTrafficWaypoints(const TArray<FVector>& Waypoints)
{
	TrafficWaypoints = Waypoints;
	TrafficIndex = 0;
	bTrafficEnabled = TrafficWaypoints.Num() > 1;
}

void ABloodVehiclePawn::ApplyDamageToVehicle(float Amount)
{
	if (Amount <= 0.0f || bWrecked)
	{
		return;
	}
	Health = FMath::Max(0.0f, Health - Amount);
	if (Health <= 0.0f)
	{
		bWrecked = true;
		CurrentSpeed = 0.0f;
		UE_LOG(LogBloodWorld, Warning, TEXT("Vehicle wrecked (kind=%d)"), (int32)VehicleKind);
	}
	OnVehicleHealthChanged.Broadcast(GetHealth01());
}

float ABloodVehiclePawn::GroundHeightAt(const FVector& WorldXZ) const
{
	const UWorld* World = GetWorld();
	if (!World)
	{
		return WorldXZ.Z;
	}
	FHitResult Hit;
	const FVector Start = WorldXZ + FVector(0.0f, 0.0f, 300.0f);
	const FVector End = WorldXZ - FVector(0.0f, 0.0f, 600.0f);
	FCollisionQueryParams Params(TEXT("BloodVehicleGround"), false, this);
	Params.AddIgnoredActor(this);
	if (World->LineTraceSingleByChannel(Hit, Start, End, ECC_WorldStatic, Params))
	{
		return Hit.ImpactPoint.Z;
	}
	return WorldXZ.Z - 400.0f;
}

void ABloodVehiclePawn::UpdateGroundAndAttitude(float DeltaSeconds, float& OutGroundZ)
{
	const FVector Loc = GetActorLocation();
	OutGroundZ = GroundHeightAt(Loc);

	const FVector Fwd = FRotator(0.0f, HeadingDeg, 0.0f).Vector();
	const float FrontZ = GroundHeightAt(Loc + Fwd * 180.0f);
	const float RearZ = GroundHeightAt(Loc - Fwd * 180.0f);
	const FVector RightVec = FRotationMatrix(FRotator(0.0f, HeadingDeg, 0.0f)).GetUnitAxis(EAxis::Y);
	const float RightZ = GroundHeightAt(Loc + RightVec * 120.0f);
	const float LeftZ = GroundHeightAt(Loc - RightVec * 120.0f);
	const float TargetPitch = FMath::Clamp(FMath::RadiansToDegrees(FMath::Atan2(RearZ - FrontZ, 360.0f)), -20.0f, 20.0f);
	float TargetRoll = FMath::Clamp(FMath::RadiansToDegrees(FMath::Atan2(LeftZ - RightZ, 240.0f)), -15.0f, 15.0f);
	if (VehicleKind == EBloodVehicleKind::Motorcycle)
	{
		TargetRoll += VisualSteerDeg * FMath::Clamp(FMath::Abs(CurrentSpeed) / 4000.0f, 0.0f, 1.0f) * 0.6f;
	}
	const FRotator Current = GetActorRotation();
	SetActorRotation(FRotator(
		FMath::FInterpTo(Current.Pitch, TargetPitch, DeltaSeconds, 6.0f),
		HeadingDeg,
		FMath::FInterpTo(Current.Roll, TargetRoll, DeltaSeconds, 6.0f)));
}

void ABloodVehiclePawn::UpdateWheelVisuals(float DeltaSeconds)
{
	WheelSpinDeg += (CurrentSpeed * DeltaSeconds / FMath::Max(WheelRadius, 1.0f)) * (180.0f / PI);
	const float SteerVisual = VisualSteerDeg;
	for (int32 i = 0; i < WheelMeshes.Num(); ++i)
	{
		UStaticMeshComponent* Wheel = WheelMeshes[i];
		if (!Wheel)
		{
			continue;
		}
		const bool bFront = i < 2;
		Wheel->SetRelativeRotation(FRotator(90.0f, bFront ? SteerVisual : 0.0f, WheelSpinDeg));
	}
}

void ABloodVehiclePawn::UpdateTraffic(float DeltaSeconds)
{
	if (!bTrafficEnabled || TrafficWaypoints.Num() == 0 || CurrentDriver.IsValid() || bWrecked)
	{
		TrafficThrottle = 0.0f;
		TrafficSteer = 0.0f;
		return;
	}
	const FVector Target = TrafficWaypoints[TrafficIndex];
	const FVector ToTarget = Target - GetActorLocation();
	if (ToTarget.Size2D() < 500.0f)
	{
		TrafficIndex = (TrafficIndex + 1) % TrafficWaypoints.Num();
	}
	const float DesiredYaw = FMath::RadiansToDegrees(FMath::Atan2(ToTarget.Y, ToTarget.X));
	float YawError = FMath::FindDeltaAngleDegrees(HeadingDeg, DesiredYaw);
	TrafficSteer = FMath::Clamp(YawError / 35.0f, -1.0f, 1.0f);
	TrafficThrottle = FMath::Abs(YawError) > 70.0f ? 0.25f : 0.7f;
}

void ABloodVehiclePawn::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (DeltaSeconds <= 0.0f)
	{
		return;
	}
	UpdateTraffic(DeltaSeconds);
	UpdateDriving(DeltaSeconds);

	if (EngineAudio && EngineAudio->IsPlaying())
	{
		const float Ratio = FMath::Clamp(FMath::Abs(CurrentSpeed) / FMath::Max(MaxForwardSpeed, 1.0f), 0.0f, 1.0f);
		EngineAudio->SetPitchMultiplier(0.65f + Ratio * 1.15f);
		EngineAudio->SetVolumeMultiplier(0.45f + Ratio * 0.55f);
	}
}

void ABloodVehiclePawn::UpdateDriving(float DeltaSeconds)
{
	const bool bPlayerDriving = CurrentDriver.IsValid();

	float Throttle = 0.0f;
	float Steer = 0.0f;
	if (bPlayerDriving)
	{
		Throttle = (bGasHeld ? 1.0f : 0.0f) - (bReverseHeld ? 1.0f : 0.0f) + LegacyThrottleValue;
		Steer = (bSteerRightHeld ? 1.0f : 0.0f) - (bSteerLeftHeld ? 1.0f : 0.0f) + LegacySteerValue;
	}
	else
	{
		Throttle = TrafficThrottle;
		Steer = TrafficSteer;
	}
	Throttle = FMath::Clamp(Throttle, -1.0f, 1.0f);
	Steer = FMath::Clamp(Steer, -1.0f, 1.0f);

	if (bWrecked)
	{
		Throttle = 0.0f;
	}

	// Longitudinal model
	if (bBrakeHeld && bPlayerDriving)
	{
		const float Decel = BrakeDeceleration * DeltaSeconds;
		CurrentSpeed = FMath::Abs(CurrentSpeed) <= Decel ? 0.0f : CurrentSpeed - FMath::Sign(CurrentSpeed) * Decel;
	}
	else if (Throttle > 0.0f)
	{
		const float Taper = FMath::Max(0.0f, 1.0f - CurrentSpeed / MaxForwardSpeed);
		CurrentSpeed += Acceleration * Throttle * Taper * DeltaSeconds;
	}
	else if (Throttle < 0.0f)
	{
		if (CurrentSpeed > 60.0f)
		{
			CurrentSpeed = FMath::Max(0.0f, CurrentSpeed + Acceleration * Throttle * DeltaSeconds);
		}
		else
		{
			const float Taper = FMath::Max(0.0f, 1.0f - FMath::Abs(CurrentSpeed) / MaxReverseSpeed);
			CurrentSpeed += Acceleration * 0.7f * Throttle * Taper * DeltaSeconds;
		}
	}
	CurrentSpeed -= CurrentSpeed * DragCoefficient * DeltaSeconds;
	if (!bPlayerDriving && !bTrafficEnabled && FMath::Abs(Throttle) < 0.01f)
	{
		// Parked handbrake when nobody drives it.
		CurrentSpeed = FMath::FInterpTo(CurrentSpeed, 0.0f, DeltaSeconds, 6.0f);
		if (FMath::Abs(CurrentSpeed) < 1.0f)
		{
			CurrentSpeed = 0.0f;
		}
	}
	CurrentSpeed = FMath::Clamp(CurrentSpeed, -MaxReverseSpeed, MaxForwardSpeed);

	// Steering (speed-sensitive)
	const float SpeedRatio = FMath::Clamp(CurrentSpeed / 700.0f, -1.0f, 1.0f);
	HeadingDeg += Steer * TurnRateDegPerSec * SpeedRatio * DeltaSeconds * (1.0f - 0.35f * FMath::Abs(CurrentSpeed) / FMath::Max(MaxForwardSpeed, 1.0f));
	HeadingDeg = FMath::Fmod(HeadingDeg, 360.0f);
	VisualSteerDeg = Steer * MaxSteerDeg * (1.0f / (1.0f + FMath::Abs(CurrentSpeed) / 3500.0f));

	// Vertical / ground following
	float GroundZ = 0.0f;
	UpdateGroundAndAttitude(DeltaSeconds, GroundZ);
	const float DesiredZ = GroundZ + WheelRadius;
	FVector Loc = GetActorLocation();
	if (Loc.Z > DesiredZ + 1.0f)
	{
		bGrounded = false;
		VerticalVelocity -= 1900.0f * DeltaSeconds;
		Loc.Z += VerticalVelocity * DeltaSeconds;
		if (Loc.Z <= DesiredZ)
		{
			if (VerticalVelocity < -1400.0f)
			{
				ApplyDamageToVehicle((-VerticalVelocity - 1400.0f) * 0.02f);
			}
			Loc.Z = DesiredZ;
			VerticalVelocity = 0.0f;
			bGrounded = true;
		}
	}
	else
	{
		bGrounded = true;
		VerticalVelocity = 0.0f;
		Loc.Z = FMath::FInterpTo(Loc.Z, DesiredZ, DeltaSeconds, 18.0f);
	}

	// Horizontal integration with sweep collision
	const FVector Fwd = FRotator(0.0f, HeadingDeg, 0.0f).Vector();
	const FVector NewLoc = Loc + Fwd * (CurrentSpeed * DeltaSeconds);
	FHitResult Hit;
	const FRotator NewRot = GetActorRotation();
	const FVector DeltaLoc = NewLoc - Loc;
	const bool bMoved = RootComponent ? RootComponent->MoveComponent(DeltaLoc, NewRot, true, &Hit, MOVECOMP_NoFlags, ETeleportType::None) : false;
	if (!bMoved && Hit.bBlockingHit)
	{
		const float Impact = FMath::Abs(CurrentSpeed);
		if (Impact > 900.0f)
		{
			ApplyDamageToVehicle((Impact - 900.0f) * 0.012f);
		}
		CurrentSpeed = Impact > 300.0f ? -CurrentSpeed * 0.12f : 0.0f;
	}
	UpdateWheelVisuals(DeltaSeconds);
}
