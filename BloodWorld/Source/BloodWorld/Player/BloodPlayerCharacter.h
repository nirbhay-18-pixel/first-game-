// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// Player module: third-person character - locomotion states (walk/run/sprint/crouch/jump/swim),
// health/stamina, interaction focus, surface footsteps, camera rig wiring, vehicle enter/exit hooks.
// Animation: exposes GetMovementState()/speeds for an AnimBP; the placeholder mesh is swapped for a
// licensed skeletal mesh + AnimBP in the editor (see Content/Maps/README.md). No fake animation claimed.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "Core/BloodTypes.h"
#include "BloodPlayerCharacter.generated.h"

class UBloodCameraRig;
class UCameraComponent;
class UBloodInventoryComponent;
class USphereComponent;
class UInputAction;
class UInputMappingContext;
struct FInputActionValue;

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnBloodHealthChanged, float, NewHealth01);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnBloodStaminaChanged, float, NewStamina01);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnBloodInteractPromptChanged, FText, NewPrompt);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnBloodPlayerDied, ABloodPlayerCharacter*, DeadPlayer);

UCLASS(Config = Game)
class BLOODWORLD_API ABloodPlayerCharacter : public ACharacter
{
	GENERATED_BODY()

public:
	ABloodPlayerCharacter();

	virtual void Tick(float DeltaSeconds) override;
	virtual void SetupPlayerInputComponent(class UInputComponent* PlayerInputComponent) override;
	virtual float TakeDamage(float DamageAmount, const FDamageEvent& DamageEvent, AController* EventInstigator, AActor* DamageCauser) override;

	// ---- State accessors (used by HUD, AnimBP, save system) ----
	UFUNCTION(BlueprintPure, Category = "Blood|Player")
	EBloodMovementState GetMovementState() const;

	UFUNCTION(BlueprintPure, Category = "Blood|Player")
	float GetHealth01() const { return HealthMax > 0.0f ? FMath::Clamp(Health / HealthMax, 0.0f, 1.0f) : 0.0f; }

	UFUNCTION(BlueprintPure, Category = "Blood|Player")
	float GetStamina01() const { return StaminaMax > 0.0f ? FMath::Clamp(Stamina / StaminaMax, 0.0f, 1.0f) : 0.0f; }

	UFUNCTION(BlueprintPure, Category = "Blood|Player")
	float GetCurrentHealth() const { return Health; }

	UFUNCTION(BlueprintPure, Category = "Blood|Player")
	float GetCurrentStamina() const { return Stamina; }

	UFUNCTION(BlueprintPure, Category = "Blood|Player")
	bool IsSwimming() const { return bInWater; }

	UFUNCTION(BlueprintPure, Category = "Blood|Player")
	bool IsDrivingVehicle() const { return bIsDriving; }

	UFUNCTION(BlueprintPure, Category = "Blood|Player")
	UBloodInventoryComponent* GetBloodInventory() const { return Inventory; }

	/** Code-built Enhanced Input context (outer-code: used by vehicles to suspend it while driving). */
	UInputMappingContext* GetBloodInputContext() const { return MoveMappingContext; }

	/** Currently focused interactable (trace first, then nearest overlap), or nullptr. */
	UFUNCTION(BlueprintPure, Category = "Blood|Player")
	AActor* GetFocusedInteractable() const { return FocusedInteractable.Get(); }

	void SetHealth(float NewHealth);
	void SetStamina(float NewStamina);
	void AddHealth(float Amount);

	/** Called by vehicles on possess/release so the hidden body stops simulating. */
	void SetDrivingState(bool bDriving);

	UPROPERTY(BlueprintAssignable, Category = "Blood|Player")
	FOnBloodHealthChanged OnHealthChanged;

	UPROPERTY(BlueprintAssignable, Category = "Blood|Player")
	FOnBloodStaminaChanged OnStaminaChanged;

	UPROPERTY(BlueprintAssignable, Category = "Blood|Player")
	FOnBloodInteractPromptChanged OnInteractPromptChanged;

	UPROPERTY(BlueprintAssignable, Category = "Blood|Player")
	FOnBloodPlayerDied OnPlayerDied;

protected:
	virtual void BeginPlay() override;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Camera")
	UBloodCameraRig* CameraBoom = nullptr;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Camera")
	UCameraComponent* FollowCamera = nullptr;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Inventory")
	UBloodInventoryComponent* Inventory = nullptr;

	// Placeholder visual (engine basic shape) until a licensed character mesh is assigned in the editor.
	UPROPERTY(VisibleAnywhere, Category = "Blood|Player")
	UStaticMeshComponent* BodyMesh = nullptr;

	UPROPERTY(VisibleAnywhere, Category = "Blood|Player")
	USphereComponent* InteractSphere = nullptr;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Movement")
	float WalkSpeed = 170.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Movement")
	float RunSpeed = 420.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Movement")
	float SprintSpeed = 680.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Movement")
	float SwimSpeed = 340.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Movement")
	float InteractDistance = 320.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Player")
	float HealthMax = 100.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Player")
	float StaminaMax = 100.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Camera")
	float MouseSensitivity = 0.14f;

	UPROPERTY(EditAnywhere, Category = "Blood|Audio")
	TMap<FName, USoundBase*> FootstepSounds;

	UPROPERTY(EditAnywhere, Category = "Blood|Audio")
	USoundBase* LandSound = nullptr;

	UPROPERTY(EditAnywhere, Category = "Blood|Audio")
	USoundBase* JumpSound = nullptr;

private:
	UFUNCTION()
	void HandleSettingsChanged(int32 QualityPreset);

	bool bInvertYLook = false;

	// Input (Enhanced Input built in code; legacy fallback to DefaultInput.ini axes)
	void CreateInputAssets();
	bool BindEnhancedInput(class UInputComponent* PlayerInputComponent);
	void BindLegacyInput(class UInputComponent* PlayerInputComponent);

	void InputStickX(const FInputActionValue& Value) { AnalogMove.X = Value.Get<float>(); }
	void InputStickY(const FInputActionValue& Value) { AnalogMove.Y = Value.Get<float>(); }
	void InputStickXCompleted(const FInputActionValue& Value) { AnalogMove.X = 0.0f; }
	void InputStickYCompleted(const FInputActionValue& Value) { AnalogMove.Y = 0.0f; }
	void InputTurn(const FInputActionValue& Value);
	void InputLookUpEI(const FInputActionValue& Value);
	void InputZoom(const FInputActionValue& Value);
	void InputForwardStarted(const FInputActionValue& Value) { bForwardHeld = true; }
	void InputForwardCompleted(const FInputActionValue& Value) { bForwardHeld = false; }
	void InputBackStarted(const FInputActionValue& Value) { bBackHeld = true; }
	void InputBackCompleted(const FInputActionValue& Value) { bBackHeld = false; }
	void InputLeftStarted(const FInputActionValue& Value) { bLeftHeld = true; }
	void InputLeftCompleted(const FInputActionValue& Value) { bLeftHeld = false; }
	void InputRightStarted(const FInputActionValue& Value) { bRightHeld = true; }
	void InputRightCompleted(const FInputActionValue& Value) { bRightHeld = false; }
	void InputSprintStarted(const FInputActionValue& Value) { bSprintHeld = true; }
	void InputSprintCompleted(const FInputActionValue& Value) { bSprintHeld = false; }
	void InputInteractStarted(const FInputActionValue& Value);
	void InputCrouchStarted(const FInputActionValue& Value);
	void InputCrouchCompleted(const FInputActionValue& Value) { bSwimDownHeld = false; }
	void InputJumpStarted(const FInputActionValue& Value);
	void InputJumpCompleted(const FInputActionValue& Value);

	void LegacyMoveForward(float Value);
	void LegacyMoveRight(float Value);
	void LegacyLookTurn(float Value) { AddControllerYawInput(Value * MouseSensitivity * 3.0f); }
	void LegacyLookUp(float Value) { AddControllerPitchInput(-Value * MouseSensitivity * 3.0f); }
	void LegacyZoom(float Value);
	void LegacyInteract() { InputInteractStarted(FInputActionValue()); }
	void LegacyCrouch() { InputCrouchStarted(FInputActionValue()); }
	void LegacySprintStarted() { bSprintHeld = true; }
	void LegacySprintCompleted() { bSprintHeld = false; }

	void UpdateLocomotion(float DeltaSeconds);
	void UpdateStamina(float DeltaSeconds, bool bSprintingNow);
	void UpdateFootsteps(float DeltaSeconds);
	void UpdateInteractFocus();
	void UpdateSwimming(float DeltaSeconds);
	AActor* FindInteractableByTrace() const;
	AActor* FindNearestInteractable() const;
	bool CanInteractWith(AActor* Actor) const;

	UFUNCTION()
	void OnInteractSphereBeginOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult);

	UFUNCTION()
	void OnInteractSphereEndOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex);

	UFUNCTION()
	void OnCapsuleBeginOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult);

	UFUNCTION()
	void OnCapsuleEndOverlap(UPrimitiveComponent* OverlappedComponent, AActor* OtherActor, UPrimitiveComponent* OtherComponent, int32 OtherBodyIndex);

	// Code-built Enhanced Input assets (transient package; created once per pawn instance)
	UPROPERTY(Transient)
	UInputMappingContext* MoveMappingContext = nullptr;

	UPROPERTY(Transient)
	TArray<TObjectPtr<UInputAction>> InputActions;

	float Health = 100.0f;
	float Stamina = 100.0f;
	float TimeSinceDamage = 100.0f;
	float TimeSinceSprint = 100.0f;
	bool bStaminaExhausted = false;

	TFunction<UInputAction*(const TCHAR*)> FindInputAction;
	float LegacyForwardValue = 0.0f;
	float LegacyRightValue = 0.0f;
	bool bSwimDownHeld = false;

	bool bForwardHeld = false;
	bool bBackHeld = false;
	bool bLeftHeld = false;
	bool bRightHeld = false;
	bool bSprintHeld = false;
	bool bJumpHeld = false;
	FVector2D AnalogMove = FVector2D::ZeroVector;

	bool bInWater = false;
	int32 WaterOverlapCount = 0;
	bool bIsDriving = false;
	bool bRespawning = false;
	float FootstepDistanceAccumulator = 0.0f;
	float SwimGroundCheckTimer = 0.0f;
	float FocusRefreshTimer = 0.0f;

	TWeakObjectPtr<AActor> FocusedInteractable;
	TSet<TWeakObjectPtr<AActor>> NearInteractables;
	FText LastPrompt;
};
