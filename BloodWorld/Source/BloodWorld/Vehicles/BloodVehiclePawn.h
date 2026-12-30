// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// Vehicles module: drivable car/motorcycle pawn (Alpha kinematic driving model).
// Features: enter/exit (possession), throttle/brake/reverse, speed-sensitive steering,
// ground-following + slope pitch/roll, sweep collision with impact damage, engine audio
// pitch, vehicle camera rig, parking brake, optional waypoint traffic mode (Alpha hook,
// enabled by the world loader for parked showcase vehicles in later milestones).

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "Core/BloodTypes.h"
#include "BloodVehiclePawn.generated.h"

class UBloodCameraRig;
class UCameraComponent;
class UBoxComponent;
class UStaticMeshComponent;
class UAudioComponent;
class ABloodPlayerCharacter;
class UInputAction;
class UInputMappingContext;
struct FInputActionValue;

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnBloodVehicleHealthChanged, float, NewHealth01);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnBloodVehicleEntered, ABloodVehiclePawn*, Vehicle);

UCLASS(Blueprintable)
class BLOODWORLD_API ABloodVehiclePawn : public APawn, public IBloodInteractable
{
	GENERATED_BODY()

public:
	ABloodVehiclePawn();

	virtual void Tick(float DeltaSeconds) override;
	virtual void SetupPlayerInputComponent(class UInputComponent* PlayerInputComponent) override;

	// IBloodInteractable
	virtual void Interact_Implementation(AActor* Interactor) override;
	virtual FText GetInteractionPrompt_Implementation() override;

	UFUNCTION(BlueprintPure, Category = "Blood|Vehicles")
	float GetSpeedKmh() const { return FMath::Abs(CurrentSpeed) * 0.036f; }

	UFUNCTION(BlueprintPure, Category = "Blood|Vehicles")
	float GetHealth01() const { return FMath::Clamp(Health / 100.0f, 0.0f, 1.0f); }

	UFUNCTION(BlueprintPure, Category = "Blood|Vehicles")
	bool IsWrecked() const { return bWrecked; }

	UFUNCTION(BlueprintPure, Category = "Blood|Vehicles")
	bool HasDriver() const { return CurrentDriver != nullptr; }

	UFUNCTION(BlueprintCallable, Category = "Blood|Vehicles")
	void RepairVehicle(float Amount);

	/** Traffic mode: follow waypoints (world space) in order, loop. Used by traffic AI milestone. */
	UFUNCTION(BlueprintCallable, Category = "Blood|Vehicles")
	void SetTrafficWaypoints(const TArray<FVector>& Waypoints);

	/** Enter if Interactor is the player pawn. Returns true on success. */
	UFUNCTION(BlueprintCallable, Category = "Blood|Vehicles")
	bool TryEnterVehicle(AActor* Interactor);

	UFUNCTION(BlueprintCallable, Category = "Blood|Vehicles")
	void ExitVehicle();

	UPROPERTY(BlueprintAssignable, Category = "Blood|Vehicles")
	FOnBloodVehicleHealthChanged OnVehicleHealthChanged;

	UPROPERTY(BlueprintAssignable, Category = "Blood|Vehicles")
	FOnBloodVehicleEntered OnVehicleEntered;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Vehicles")
	EBloodVehicleKind VehicleKind = EBloodVehicleKind::Car;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Vehicles")
	bool bTrafficEnabled = false;

	UPROPERTY(EditAnywhere, Category = "Blood|Vehicles|Audio")
	USoundBase* EngineSound = nullptr;

protected:
	virtual void BeginPlay() override;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Vehicles")
	USceneComponent* VehicleRoot = nullptr;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Vehicles")
	UBoxComponent* BodyCollision = nullptr;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Vehicles")
	UStaticMeshComponent* BodyMesh = nullptr;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Vehicles")
	UStaticMeshComponent* CabinMesh = nullptr;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Vehicles")
	TArray<TObjectPtr<UStaticMeshComponent>> WheelMeshes;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Camera")
	UBloodCameraRig* CameraBoom = nullptr;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Blood|Camera")
	UCameraComponent* VehicleCamera = nullptr;

	UPROPERTY(VisibleAnywhere, Category = "Blood|Vehicles|Audio")
	UAudioComponent* EngineAudio = nullptr;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Vehicles|Driving", meta = (ClampMin = "1000.0"))
	float MaxForwardSpeed = 5800.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Vehicles|Driving")
	float MaxReverseSpeed = 1200.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Vehicles|Driving")
	float Acceleration = 1400.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Vehicles|Driving")
	float BrakeDeceleration = 3800.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Vehicles|Driving")
	float DragCoefficient = 0.35f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Vehicles|Driving")
	float MaxSteerDeg = 32.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Vehicles|Driving")
	float TurnRateDegPerSec = 52.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Vehicles|Driving")
	float WheelRadius = 35.0f;

private:
	void CreateInputAssets();
	bool BindEnhancedInput(class UInputComponent* PlayerInputComponent);
	void BindLegacyInput(class UInputComponent* PlayerInputComponent);

	void InputGasStarted(const FInputActionValue& Value) { bGasHeld = true; }
	void InputGasCompleted(const FInputActionValue& Value) { bGasHeld = false; }
	void InputReverseStarted(const FInputActionValue& Value) { bReverseHeld = true; }
	void InputReverseCompleted(const FInputActionValue& Value) { bReverseHeld = false; }
	void InputSteerLeftStarted(const FInputActionValue& Value) { bSteerLeftHeld = true; }
	void InputSteerLeftCompleted(const FInputActionValue& Value) { bSteerLeftHeld = false; }
	void InputSteerRightStarted(const FInputActionValue& Value) { bSteerRightHeld = true; }
	void InputSteerRightCompleted(const FInputActionValue& Value) { bSteerRightHeld = false; }
	void InputBrakeStarted(const FInputActionValue& Value) { bBrakeHeld = true; }
	void InputBrakeCompleted(const FInputActionValue& Value) { bBrakeHeld = false; }
	void InputExitStarted(const FInputActionValue& Value) { ExitVehicle(); }
	void InputZoom(const FInputActionValue& Value);

	void LegacyThrottle(float Value) { LegacyThrottleValue = Value; }
	void LegacySteer(float Value) { LegacySteerValue = Value; }
	void LegacyBrakeStarted() { bBrakeHeld = true; }
	void LegacyBrakeCompleted() { bBrakeHeld = false; }
	void LegacyExit() { ExitVehicle(); }

	void ApplyDamageToVehicle(float Amount);
	void UpdateDriving(float DeltaSeconds);
	void UpdateTraffic(float DeltaSeconds);
	void UpdateGroundAndAttitude(float DeltaSeconds, float& OutGroundZ);
	void UpdateWheelVisuals(float DeltaSeconds);
	float GroundHeightAt(const FVector& WorldXZ) const;

	UPROPERTY(Transient)
	UInputMappingContext* DriveMappingContext = nullptr;

	UPROPERTY(Transient)
	TArray<TObjectPtr<UInputAction>> DriveActions;

	TFunction<UInputAction*(const TCHAR*)> FindDriveAction;

	UPROPERTY(Transient)
	TWeakObjectPtr<ABloodPlayerCharacter> CurrentDriver;

	UPROPERTY(Transient)
	UInputMappingContext* RemovedPlayerContext = nullptr;

	TArray<FVector> TrafficWaypoints;
	int32 TrafficIndex = 0;

	float CurrentSpeed = 0.0f;
	float HeadingDeg = 0.0f;
	float VerticalVelocity = 0.0f;
	float WheelSpinDeg = 0.0f;
	float VisualSteerDeg = 0.0f;
	float Health = 100.0f;
	bool bWrecked = false;
	bool bGrounded = true;

	bool bGasHeld = false;
	bool bReverseHeld = false;
	bool bSteerLeftHeld = false;
	bool bSteerRightHeld = false;
	bool bBrakeHeld = false;
	float LegacyThrottleValue = 0.0f;
	float LegacySteerValue = 0.0f;
	float TrafficThrottle = 0.0f;
	float TrafficSteer = 0.0f;
};
