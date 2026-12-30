// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "Player/BloodPlayerCharacter.h"
#include "BloodWorld.h"
#include "Camera/BloodCameraRig.h"
#include "Inventory/BloodInventoryComponent.h"
#include "Audio/BloodAudioStatics.h"
#include "Components/CapsuleComponent.h"
#include "Components/SphereComponent.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "Camera/CameraComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "InputAction.h"
#include "InputMappingContext.h"
#include "Kismet/GameplayStatics.h"
#include "SaveSystem/BloodSaveSubsystem.h"
#include "UObject/Package.h"

ABloodPlayerCharacter::ABloodPlayerCharacter()
{
	PrimaryActorTick.bCanExecuteOnServer = true;

	UCapsuleComponent* Capsule = GetCapsuleComponent();
	Capsule->InitCapsuleSize(42.0f, 88.0f);

	UCharacterMovementComponent* Move = GetCharacterMovement();
	Move->MaxWalkSpeed = RunSpeed;
	Move->MaxFlySpeed = SwimSpeed;
	Move->GravityScale = 1.35f;
	Move->JumpZVelocity = 520.0f;
	Move->AirControl = 0.35f;
	Move->bOrientRotationToMovement = true;
	Move->RotationRate = FRotator(0.0f, 540.0f, 0.0f);
	Move->CrouchedHalfHeight = 55.0f;
	bUseControllerRotationYaw = false;

	CameraBoom = CreateDefaultSubobject<UBloodCameraRig>(TEXT("CameraBoom"));
	CameraBoom->SetupAttachment(GetRootComponent());
	CameraBoom->TargetArmLength = 450.0f;
	CameraBoom->TargetArmLengthValue = 450.0f;

	FollowCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
	FollowCamera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);
	FollowCamera->bUsePawnControlRotation = false;

	BodyMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BodyMesh"));
	BodyMesh->SetupAttachment(Capsule);
	BodyMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	BodyMesh->SetRelativeScale3D(FVector(0.64f, 0.64f, 1.76f));
	if (const UStaticMesh* Cylinder = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder")))
	{
		BodyMesh->SetStaticMesh(Cylinder);
	}
	if (USkeletalMeshComponent* Skeletal = GetMesh())
	{
		Skeletal->SetVisibility(false);
		Skeletal->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	}

	InteractSphere = CreateDefaultSubobject<USphereComponent>(TEXT("InteractSphere"));
	InteractSphere->SetupAttachment(Capsule);
	InteractSphere->InitSphereRadius(300.0f);
	InteractSphere->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
	InteractSphere->SetCollisionResponseToAllChannels(ECR_Ignore);
	InteractSphere->SetCollisionResponseToChannel(ECC_WorldDynamic, ECR_Overlap);
	InteractSphere->SetCollisionResponseToChannel(ECC_Pawn, ECR_Overlap);
	InteractSphere->SetGenerateOverlapEvents(true);

	Inventory = CreateDefaultSubobject<UBloodInventoryComponent>(TEXT("Inventory"));
}

void ABloodPlayerCharacter::BeginPlay()
{
	Super::BeginPlay();
	Health = HealthMax;
	Stamina = StaminaMax;
	GetCapsuleComponent()->OnComponentBeginOverlap.AddDynamic(this, &ABloodPlayerCharacter::OnCapsuleBeginOverlap);
	GetCapsuleComponent()->OnComponentEndOverlap.AddDynamic(this, &ABloodPlayerCharacter::OnCapsuleEndOverlap);
	InteractSphere->OnComponentBeginOverlap.AddDynamic(this, &ABloodPlayerCharacter::OnInteractSphereBeginOverlap);
	InteractSphere->OnComponentEndOverlap.AddDynamic(this, &ABloodPlayerCharacter::OnInteractSphereEndOverlap);
	if (UGameInstance* GI = GetGameInstance())
	{
		if (UBloodSaveSubsystem* Saves = GI->GetSubsystem<UBloodSaveSubsystem>())
		{
			bInvertYLook = Saves->GetInvertY();
			Saves->OnSettingsChanged.AddDynamic(this, &ABloodPlayerCharacter::HandleSettingsChanged);
		}
	}
	UE_LOG(LogBloodWorld, Log, TEXT("Blood player spawned at %s"), *GetActorLocation().ToString());
}

void ABloodPlayerCharacter::CreateInputAssets()
{
	if (MoveMappingContext)
	{
		return;
	}
	UPackage* TransientPackage = GetTransientPackage();
	auto MakeAction = [this, TransientPackage](const TCHAR* Name, EInputActionValueType Type) {
		UInputAction* Action = NewObject<UInputAction>(TransientPackage, Name);
		Action->ValueType = Type;
		Action->ActionDescription = FText::FromString(Name);
		InputActions.Add(Action);
		return Action;
	};
	auto MapKey = [this](UInputAction* Action, const FKey& Key) {
		if (Action && MoveMappingContext)
		{
			MoveMappingContext->MapKey(Action, Key);
		}
	};

	UInputAction* Forward = MakeAction(TEXT("IA_Forward"), EInputActionValueType::Boolean);
	UInputAction* Back = MakeAction(TEXT("IA_Back"), EInputActionValueType::Boolean);
	UInputAction* Left = MakeAction(TEXT("IA_Left"), EInputActionValueType::Boolean);
	UInputAction* Right = MakeAction(TEXT("IA_Right"), EInputActionValueType::Boolean);
	UInputAction* Turn = MakeAction(TEXT("IA_Turn"), EInputActionValueType::Axis1D);
	UInputAction* LookUp = MakeAction(TEXT("IA_LookUp"), EInputActionValueType::Axis1D);
	UInputAction* Zoom = MakeAction(TEXT("IA_Zoom"), EInputActionValueType::Axis1D);
	UInputAction* StickX = MakeAction(TEXT("IA_StickX"), EInputActionValueType::Axis1D);
	UInputAction* StickY = MakeAction(TEXT("IA_StickY"), EInputActionValueType::Axis1D);
	UInputAction* JumpAction = MakeAction(TEXT("IA_Jump"), EInputActionValueType::Boolean);
	UInputAction* SprintAction = MakeAction(TEXT("IA_Sprint"), EInputActionValueType::Boolean);
	UInputAction* CrouchAction = MakeAction(TEXT("IA_Crouch"), EInputActionValueType::Boolean);
	UInputAction* InteractAction = MakeAction(TEXT("IA_Interact"), EInputActionValueType::Boolean);

	MoveMappingContext = NewObject<UInputMappingContext>(TransientPackage, TEXT("IMC_BloodPlayer"));
	MapKey(Forward, EKeys::W);
	MapKey(Back, EKeys::S);
	MapKey(Left, EKeys::A);
	MapKey(Right, EKeys::D);
	MapKey(Turn, EKeys::MouseX);
	MapKey(LookUp, EKeys::MouseY);
	MapKey(Zoom, EKeys::MouseWheelAxis);
	MapKey(StickX, EKeys::Gamepad_LeftX);
	MapKey(StickY, EKeys::Gamepad_LeftY);
	MapKey(JumpAction, EKeys::SpaceBar);
	MapKey(SprintAction, EKeys::LeftShift);
	MapKey(SprintAction, EKeys::Gamepad_RightThumbstick);
	MapKey(CrouchAction, EKeys::C);
	MapKey(CrouchAction, EKeys::LeftControl);
	MapKey(InteractAction, EKeys::E);

	// Keep references reachable for binding below (resolved by name).
	FindInputAction = [this](const TCHAR* Name) {
		for (UInputAction* Action : InputActions)
		{
			if (Action && Action->GetName() == Name)
			{
				return Action;
			}
		}
		return (UInputAction*)nullptr;
	};
}

void ABloodPlayerCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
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

bool ABloodPlayerCharacter::BindEnhancedInput(UInputComponent* PlayerInputComponent)
{
	UEnhancedInputComponent* Enhanced = Cast<UEnhancedInputComponent>(PlayerInputComponent);
	if (!Enhanced || !MoveMappingContext)
	{
		return false;
	}
	auto Bind = [Enhanced, this](const TCHAR* Name, ETriggerEvent Event, void (ABloodPlayerCharacter::*Func)(const FInputActionValue&)) {
		UInputAction* Action = FindInputAction(Name);
		if (Action)
		{
			Enhanced->BindAction(Action, Event, this, Func);
		}
	};
	Bind(TEXT("IA_Forward"), ETriggerEvent::Started, &ABloodPlayerCharacter::InputForwardStarted);
	Bind(TEXT("IA_Forward"), ETriggerEvent::Completed, &ABloodPlayerCharacter::InputForwardCompleted);
	Bind(TEXT("IA_Back"), ETriggerEvent::Started, &ABloodPlayerCharacter::InputBackStarted);
	Bind(TEXT("IA_Back"), ETriggerEvent::Completed, &ABloodPlayerCharacter::InputBackCompleted);
	Bind(TEXT("IA_Left"), ETriggerEvent::Started, &ABloodPlayerCharacter::InputLeftStarted);
	Bind(TEXT("IA_Left"), ETriggerEvent::Completed, &ABloodPlayerCharacter::InputLeftCompleted);
	Bind(TEXT("IA_Right"), ETriggerEvent::Started, &ABloodPlayerCharacter::InputRightStarted);
	Bind(TEXT("IA_Right"), ETriggerEvent::Completed, &ABloodPlayerCharacter::InputRightCompleted);
	Bind(TEXT("IA_Turn"), ETriggerEvent::Triggered, &ABloodPlayerCharacter::InputTurn);
	Bind(TEXT("IA_LookUp"), ETriggerEvent::Triggered, &ABloodPlayerCharacter::InputLookUpEI);
	Bind(TEXT("IA_Zoom"), ETriggerEvent::Triggered, &ABloodPlayerCharacter::InputZoom);
	Bind(TEXT("IA_StickX"), ETriggerEvent::Triggered, &ABloodPlayerCharacter::InputStickX);
	Bind(TEXT("IA_StickX"), ETriggerEvent::Completed, &ABloodPlayerCharacter::InputStickXCompleted);
	Bind(TEXT("IA_StickY"), ETriggerEvent::Triggered, &ABloodPlayerCharacter::InputStickY);
	Bind(TEXT("IA_StickY"), ETriggerEvent::Completed, &ABloodPlayerCharacter::InputStickYCompleted);
	Bind(TEXT("IA_Jump"), ETriggerEvent::Started, &ABloodPlayerCharacter::InputJumpStarted);
	Bind(TEXT("IA_Jump"), ETriggerEvent::Completed, &ABloodPlayerCharacter::InputJumpCompleted);
	Bind(TEXT("IA_Sprint"), ETriggerEvent::Started, &ABloodPlayerCharacter::InputSprintStarted);
	Bind(TEXT("IA_Sprint"), ETriggerEvent::Completed, &ABloodPlayerCharacter::InputSprintCompleted);
	Bind(TEXT("IA_Crouch"), ETriggerEvent::Started, &ABloodPlayerCharacter::InputCrouchStarted);
	Bind(TEXT("IA_Crouch"), ETriggerEvent::Completed, &ABloodPlayerCharacter::InputCrouchCompleted);
	Bind(TEXT("IA_Interact"), ETriggerEvent::Started, &ABloodPlayerCharacter::InputInteractStarted);

	if (APlayerController* PC = Cast<APlayerController>(Controller))
	{
		if (ULocalPlayer* LocalPlayer = PC->GetLocalPlayer())
		{
			if (UEnhancedInputLocalPlayerSubsystem* Subsystem = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(LocalPlayer))
			{
				if (!Subsystem->HasMappingContext(MoveMappingContext))
				{
					Subsystem->AddMappingContext(MoveMappingContext, 0);
				}
			}
		}
	}
	UE_LOG(LogBloodWorld, Log, TEXT("Enhanced Input bound for player (code-built mapping context)."));
	return true;
}

void ABloodPlayerCharacter::BindLegacyInput(UInputComponent* PlayerInputComponent)
{
	UInputComponent& Input = *PlayerInputComponent;
	Input.BindAxis(TEXT("MoveForward"), this, &ABloodPlayerCharacter::LegacyMoveForward);
	Input.BindAxis(TEXT("MoveRight"), this, &ABloodPlayerCharacter::LegacyMoveRight);
	Input.BindAxis(TEXT("LookTurn"), this, &ABloodPlayerCharacter::LegacyLookTurn);
	Input.BindAxis(TEXT("LookUp"), this, &ABloodPlayerCharacter::LegacyLookUp);
	Input.BindAxis(TEXT("CameraZoom"), this, &ABloodPlayerCharacter::LegacyZoom);
	Input.BindAction(TEXT("Jump"), IE_Pressed, this, &ABloodPlayerCharacter::Jump);
	Input.BindAction(TEXT("Jump"), IE_Released, this, &ABloodPlayerCharacter::StopJumping);
	Input.BindAction(TEXT("Sprint"), IE_Pressed, this, &ABloodPlayerCharacter::LegacySprintStarted);
	Input.BindAction(TEXT("Sprint"), IE_Released, this, &ABloodPlayerCharacter::LegacySprintCompleted);
	Input.BindAction(TEXT("Crouch"), IE_Pressed, this, &ABloodPlayerCharacter::LegacyCrouch);
	Input.BindAction(TEXT("Interact"), IE_Pressed, this, &ABloodPlayerCharacter::LegacyInteract);
	UE_LOG(LogBloodWorld, Warning, TEXT("EnhancedInputComponent unavailable - legacy input fallback active."));
}

void ABloodPlayerCharacter::InputTurn(const FInputActionValue& Value)
{
	AddControllerYawInput(Value.Get<float>() * MouseSensitivity);
}

void ABloodPlayerCharacter::HandleSettingsChanged(int32 QualityPreset)
{
	if (UGameInstance* GI = GetGameInstance())
	{
		if (UBloodSaveSubsystem* Saves = GI->GetSubsystem<UBloodSaveSubsystem>())
		{
			bInvertYLook = Saves->GetInvertY();
		}
	}
}

void ABloodPlayerCharacter::InputLookUpEI(const FInputActionValue& Value)
{
	// Raw MouseY is negative when the mouse moves up; negate so mouse-up looks up.
	// Settings > Invert Y flips the sign.
	const float Sign = bInvertYLook ? 1.0f : -1.0f;
	AddControllerPitchInput(Sign * Value.Get<float>() * MouseSensitivity);
}

void ABloodPlayerCharacter::InputZoom(const FInputActionValue& Value)
{
	const float V = Value.Get<float>();
	if (CameraBoom && !FMath::IsNearlyZero(V))
	{
		CameraBoom->ZoomBy(V);
	}
}

void ABloodPlayerCharacter::LegacyZoom(float Value)
{
	if (CameraBoom && !FMath::IsNearlyZero(Value))
	{
		CameraBoom->ZoomBy(Value);
	}
}

void ABloodPlayerCharacter::InputJumpStarted(const FInputActionValue& Value)
{
	bJumpHeld = true;
	if (!bInWater && !bIsDriving)
	{
		Jump();
		BloodAudio::PlayAtLocation(this, JumpSound, GetActorLocation(), 0.5f, 1.0f);
	}
}

void ABloodPlayerCharacter::InputJumpCompleted(const FInputActionValue& Value)
{
	bJumpHeld = false;
	StopJumping();
}

void ABloodPlayerCharacter::InputCrouchStarted(const FInputActionValue& Value)
{
	if (bInWater)
	{
		bSwimDownHeld = true;
		return;
	}
	if (bIsDriving)
	{
		return;
	}
	if (bIsCrouched)
	{
		UnCrouch();
	}
	else
	{
		Crouch();
	}
}

void ABloodPlayerCharacter::LegacyMoveForward(float Value) { LegacyForwardValue = Value; }
void ABloodPlayerCharacter::LegacyMoveRight(float Value) { LegacyRightValue = Value; }

void ABloodPlayerCharacter::InputInteractStarted(const FInputActionValue& Value)
{
	if (bIsDriving)
	{
		return;
	}
	UpdateInteractFocus();
	AActor* Target = FocusedInteractable.Get();
	if (CanInteractWith(Target))
	{
		IBloodInteractable::Execute_Interact(Target, this);
	}
}

void ABloodPlayerCharacter::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (bIsDriving || DeltaSeconds <= 0.0f)
	{
		return;
	}
	TimeSinceDamage += DeltaSeconds;
	UpdateSwimming(DeltaSeconds);
	UpdateLocomotion(DeltaSeconds);
	UpdateFootsteps(DeltaSeconds);

	FocusRefreshTimer -= DeltaSeconds;
	if (FocusRefreshTimer <= 0.0f)
	{
		FocusRefreshTimer = 0.08f;
		UpdateInteractFocus();
	}
	AnalogMove = FVector2D::ZeroVector;

	// Slow health regeneration after combat (Alpha tuning).
	if (TimeSinceDamage > 6.0f && Health > 0.0f && Health < HealthMax)
	{
		SetHealth(Health + 3.5f * DeltaSeconds);
	}
}

void ABloodPlayerCharacter::UpdateLocomotion(float DeltaSeconds)
{
	UCharacterMovementComponent* Move = GetCharacterMovement();
	if (!Move)
	{
		return;
	}
	float ForwardInput = (bForwardHeld ? 1.0f : 0.0f) - (bBackHeld ? 1.0f : 0.0f) + AnalogMove.Y + LegacyForwardValue;
	float RightInput = (bRightHeld ? 1.0f : 0.0f) - (bLeftHeld ? 1.0f : 0.0f) + AnalogMove.X + LegacyRightValue;
	ForwardInput = FMath::Clamp(ForwardInput, -1.0f, 1.0f);
	RightInput = FMath::Clamp(RightInput, -1.0f, 1.0f);
	const bool bHasInput = !FMath::IsNearlyZero(ForwardInput) || !FMath::IsNearlyZero(RightInput);

	const FRotator ControlYaw(0.0f, GetControlRotation().Yaw, 0.0f);
	const FVector ForwardVec = FRotator(0.0f, ControlYaw.Yaw, 0.0f).Vector();
	const FVector RightVec = FRotator(0.0f, ControlYaw.Yaw + 90.0f, 0.0f).Vector();
	AddMovementInput(ForwardVec, ForwardInput);
	AddMovementInput(RightVec, RightInput);

	const bool bCrouched = bIsCrouched;
	if (bInWater)
	{
		Move->MaxFlySpeed = SwimSpeed;
		const float Vertical = (bJumpHeld ? 1.0f : 0.0f) - (bSwimDownHeld ? 1.0f : 0.0f);
		if (!FMath::IsNearlyZero(Vertical))
		{
			AddMovementInput(FVector::UpVector, Vertical);
		}
		UpdateStamina(DeltaSeconds, false);
		return;
	}

	const bool bSprintingNow = bSprintHeld && !bStaminaExhausted && !bCrouched && ForwardInput > 0.1f && bHasInput;
	if (bCrouched)
	{
		Move->MaxWalkSpeed = WalkSpeed * 0.55f;
	}
	else if (bSprintingNow)
	{
		Move->MaxWalkSpeed = SprintSpeed;
	}
	else if (bHasInput && FMath::Abs(ForwardInput) < 0.35f && FMath::Abs(RightInput) < 0.35f)
	{
		Move->MaxWalkSpeed = WalkSpeed;
	}
	else
	{
		Move->MaxWalkSpeed = RunSpeed;
	}
	UpdateStamina(DeltaSeconds, bSprintingNow);
}

void ABloodPlayerCharacter::UpdateStamina(float DeltaSeconds, bool bSprintingNow)
{
	if (bSprintingNow)
	{
		TimeSinceSprint = 0.0f;
		Stamina = FMath::Max(0.0f, Stamina - 18.0f * DeltaSeconds);
		if (Stamina <= 0.0f)
		{
			bStaminaExhausted = true;
		}
	}
	else
	{
		TimeSinceSprint += DeltaSeconds;
		if (TimeSinceSprint > 0.8f)
		{
			Stamina = FMath::Min(StaminaMax, Stamina + 22.0f * DeltaSeconds);
		}
	}
	if (bStaminaExhausted && Stamina > StaminaMax * 0.25f)
	{
		bStaminaExhausted = false;
	}
	OnStaminaChanged.Broadcast(GetStamina01());
}

void ABloodPlayerCharacter::UpdateFootsteps(float DeltaSeconds)
{
	if (bInWater)
	{
		return;
	}
	UCharacterMovementComponent* Move = GetCharacterMovement();
	if (!Move || !Move->IsMovingOnGround())
	{
		return;
	}
	const float Speed = GetVelocity().Size2D();
	if (Speed < 30.0f)
	{
		return;
	}
	FootstepDistanceAccumulator += Speed * DeltaSeconds;
	const EBloodMovementState State = GetMovementState();
	float Stride = 180.0f;
	float Volume = 0.8f;
	if (State == EBloodMovementState::Crouching) { Stride = 110.0f; Volume = 0.25f; }
	else if (State == EBloodMovementState::Sprinting) { Stride = 330.0f; Volume = 1.15f; }
	else if (State == EBloodMovementState::Running) { Stride = 260.0f; Volume = 1.0f; }

	if (FootstepDistanceAccumulator < Stride)
	{
		return;
	}
	FootstepDistanceAccumulator = 0.0f;

	FHitResult Hit;
	const FVector Start = GetActorLocation() - FVector(0.0f, 0.0f, 80.0f);
	const FVector End = Start - FVector(0.0f, 0.0f, 140.0f);
	FCollisionQueryParams Params(TEXT("BloodFootstep"), false, this);
	USoundBase* Sound = nullptr;
	if (GetWorld() && GetWorld()->LineTraceSingleByChannel(Hit, Start, End, ECC_WorldStatic, Params))
	{
		const FName Surface = BloodAudio::SurfaceNameFromHit(Hit);
		if (USoundBase* const* Found = FootstepSounds.Find(Surface))
		{
			Sound = *Found;
		}
	}
	if (!Sound)
	{
		if (USoundBase* const* Fallback = FootstepSounds.Find(TEXT("Default")))
		{
			Sound = *Fallback;
		}
	}
	BloodAudio::PlayAtLocation(this, Sound, GetActorLocation(), Volume, FMath::FRandRange(0.92f, 1.08f));
}

void ABloodPlayerCharacter::UpdateSwimming(float DeltaSeconds)
{
	UCharacterMovementComponent* Move = GetCharacterMovement();
	if (!Move)
	{
		return;
	}
	if (bInWater)
	{
		if (Move->MovementMode != MOVE_Flying)
		{
			Move->SetMovementMode(MOVE_Flying);
			UE_LOG(LogBloodWorld, Log, TEXT("Player entered water - swim mode."));
		}
		SwimGroundCheckTimer -= DeltaSeconds;
		if (SwimGroundCheckTimer <= 0.0f)
		{
			SwimGroundCheckTimer = 0.25f;
			FHitResult Hit;
			const FVector Start = GetActorLocation();
			const FVector End = Start - FVector(0.0f, 0.0f, 140.0f);
			FCollisionQueryParams Params(TEXT("BloodSwimGround"), false, this);
			if (GetWorld() && GetWorld()->LineTraceSingleByChannel(Hit, Start, End, ECC_WorldStatic, Params))
			{
				// Shallow enough to stand/wade.
				Move->SetMovementMode(MOVE_Walking);
			}
		}
	}
	else if (Move->MovementMode == MOVE_Flying)
	{
		Move->SetMovementMode(MOVE_Falling);
	}
	if (!bInWater)
	{
		bSwimDownHeld = false;
	}
}

bool ABloodPlayerCharacter::CanInteractWith(AActor* Actor) const
{
	return Actor && Actor != this && Actor->GetClass()->ImplementsInterface(UBloodInteractable::StaticClass());
}

AActor* ABloodPlayerCharacter::FindInteractableByTrace() const
{
	UCameraComponent* Cam = FollowCamera;
	if (!Cam || !GetWorld())
	{
		return nullptr;
	}
	const FVector Start = Cam->GetComponentLocation();
	const FVector End = Start + Cam->GetComponentRotation().Vector() * InteractDistance;
	FHitResult Hit;
	FCollisionQueryParams Params(TEXT("BloodInteract"), true, this);
	Params.AddIgnoredActor(this);
	if (GetWorld()->LineTraceSingleByChannel(Hit, Start, End, ECC_Visibility, Params))
	{
		if (CanInteractWith(Hit.GetActor()))
		{
			return Hit.GetActor();
		}
		// Walk up attached actors (e.g. vehicle body child) to their owner.
		if (Hit.GetActor() && Hit.GetActor()->GetAttachParentActor() && CanInteractWith(Hit.GetActor()->GetAttachParentActor()))
		{
			return Hit.GetActor()->GetAttachParentActor();
		}
	}
	return nullptr;
}

AActor* ABloodPlayerCharacter::FindNearestInteractable() const
{
	AActor* Best = nullptr;
	float BestDist = InteractDistance + 80.0f;
	for (const TWeakObjectPtr<AActor>& Weak : NearInteractables)
	{
		AActor* Actor = Weak.Get();
		if (!CanInteractWith(Actor))
		{
			continue;
		}
		const float D = FVector::Dist(GetActorLocation(), Actor->GetActorLocation());
		if (D < BestDist)
		{
			BestDist = D;
			Best = Actor;
		}
	}
	return Best;
}

void ABloodPlayerCharacter::UpdateInteractFocus()
{
	AActor* NewFocus = FindInteractableByTrace();
	if (!NewFocus)
	{
		NewFocus = FindNearestInteractable();
	}
	FocusedInteractable = NewFocus;
	FText Prompt;
	if (NewFocus)
	{
		Prompt = IBloodInteractable::Execute_GetInteractionPrompt(NewFocus);
		if (Prompt.IsEmpty())
		{
			Prompt = FText::FromString(TEXT("E - Interact"));
		}
	}
	if (Prompt.ToString() != LastPrompt.ToString())
	{
		LastPrompt = Prompt;
		OnInteractPromptChanged.Broadcast(Prompt);
	}
}

EBloodMovementState ABloodPlayerCharacter::GetMovementState() const
{
	if (bIsDriving)
	{
		return EBloodMovementState::Driving;
	}
	if (bInWater)
	{
		return EBloodMovementState::Swimming;
	}
	const UCharacterMovementComponent* Move = GetCharacterMovement();
	if (Move && Move->IsFalling())
	{
		return GetVelocity().Z > 100.0f ? EBloodMovementState::Jumping : EBloodMovementState::Falling;
	}
	if (bIsCrouched)
	{
		return EBloodMovementState::Crouching;
	}
	const float Speed = GetVelocity().Size2D();
	if (Speed > SprintSpeed * 0.85f)
	{
		return EBloodMovementState::Sprinting;
	}
	if (Speed > RunSpeed * 0.75f)
	{
		return EBloodMovementState::Running;
	}
	if (Speed > 12.0f)
	{
		return EBloodMovementState::Walking;
	}
	return EBloodMovementState::Idle;
}

float ABloodPlayerCharacter::TakeDamage(float DamageAmount, const FDamageEvent& DamageEvent, AController* EventInstigator, AActor* DamageCauser)
{
	if (bIsDriving || bRespawning || DamageAmount <= 0.0f)
	{
		return 0.0f;
	}
	const float Applied = Super::TakeDamage(DamageAmount, DamageEvent, EventInstigator, DamageCauser);
	TimeSinceDamage = 0.0f;
	SetHealth(Health - Applied);
	if (Health <= 0.0f)
	{
		OnPlayerDied.Broadcast(this);
		if (AGameModeBase* GM = GetWorld() ? GetWorld()->GetAuthGameMode() : nullptr)
		{
			if (Controller)
			{
				bRespawning = true;
				SetHealth(HealthMax);
				Stamina = StaminaMax;
				GM->RestartPlayer(Controller);
				bRespawning = false;
			}
		}
	}
	return Applied;
}

void ABloodPlayerCharacter::SetHealth(float NewHealth)
{
	Health = FMath::Clamp(NewHealth, 0.0f, HealthMax);
	OnHealthChanged.Broadcast(GetHealth01());
}

void ABloodPlayerCharacter::SetStamina(float NewStamina)
{
	Stamina = FMath::Clamp(NewStamina, 0.0f, StaminaMax);
	OnStaminaChanged.Broadcast(GetStamina01());
}

void ABloodPlayerCharacter::AddHealth(float Amount)
{
	SetHealth(Health + Amount);
}

void ABloodPlayerCharacter::SetDrivingState(bool bDriving)
{
	bIsDriving = bDriving;
	SetActorHiddenInGame(bDriving);
	SetActorTickEnabled(!bDriving);
	GetCapsuleComponent()->SetCollisionEnabled(bDriving ? ECollisionEnabled::NoCollision : ECollisionEnabled::QueryAndPhysics);
	if (bDriving)
	{
		bForwardHeld = bBackHeld = bLeftHeld = bRightHeld = bSprintHeld = false;
	}
}

void ABloodPlayerCharacter::OnInteractSphereBeginOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult)
{
	if (OtherActor && OtherActor != this)
	{
		NearInteractables.Add(OtherActor);
	}
}

void ABloodPlayerCharacter::OnInteractSphereEndOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex)
{
	if (OtherActor)
	{
		NearInteractables.Remove(OtherActor);
	}
}

void ABloodPlayerCharacter::OnCapsuleBeginOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult)
{
	if (OtherActor && OtherActor->ActorHasTag(TEXT("BloodWaterVolume")))
	{
		++WaterOverlapCount;
		bInWater = WaterOverlapCount > 0;
	}
}

void ABloodPlayerCharacter::OnCapsuleEndOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex)
{
	if (OtherActor && OtherActor->ActorHasTag(TEXT("BloodWaterVolume")))
	{
		WaterOverlapCount = FMath::Max(0, WaterOverlapCount - 1);
		bInWater = WaterOverlapCount > 0;
	}
}
