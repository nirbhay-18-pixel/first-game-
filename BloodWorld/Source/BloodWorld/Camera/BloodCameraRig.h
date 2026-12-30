// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// Camera module: spring-arm rig with collision testing, lag and smooth zoom.
// Used by both the player character and vehicles. Collision is handled natively by
// USpringArmComponent (bDoCollisionTest), so the camera never clips through walls
// that block the Visibility trace channel used by the arm probe.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/SpringArmComponent.h"
#include "BloodCameraRig.generated.h"

UCLASS(ClassGroup = Blood, meta = (BlueprintSpawnableComponent))
class BLOODWORLD_API UBloodCameraRig : public USpringArmComponent
{
	GENERATED_BODY()

public:
	UBloodCameraRig();

	/** Mouse wheel / pinch zoom. Delta is typically -1..1 per notch. */
	UFUNCTION(BlueprintCallable, Category = "Blood|Camera")
	void ZoomBy(float Delta);

	UFUNCTION(BlueprintCallable, Category = "Blood|Camera")
	void SetTargetArmLength(float NewLength);

	UFUNCTION(BlueprintPure, Category = "Blood|Camera")
	float GetTargetArmLength() const { return TargetArmLengthValue; }

	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Camera", meta = (ClampMin = "100.0", ClampMax = "1500.0"))
	float MinArmLength = 160.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Camera", meta = (ClampMin = "100.0", ClampMax = "2500.0"))
	float MaxArmLength = 900.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Camera")
	float ZoomStepCm = 90.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Camera")
	float ZoomSmoothSpeed = 8.0f;

	float TargetArmLengthValue = 450.0f;
};
