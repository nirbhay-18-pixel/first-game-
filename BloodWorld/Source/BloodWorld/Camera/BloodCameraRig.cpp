// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "Camera/BloodCameraRig.h"

UBloodCameraRig::UBloodCameraRig()
{
	PrimaryComponentTick.bCanEverTick = true;
	TargetArmLength = 450.0f;
	TargetArmLengthValue = 450.0f;
	bDoCollisionTest = true;
	bUsePawnControlRotation = true;
	bEnableCameraLag = true;
	CameraLagSpeed = 12.0f;
	bEnableCameraRotationLag = false;
	ProbeChannel = ECC_Camera;
	SetRelativeLocation(FVector(0.0f, 0.0f, 60.0f));
}

void UBloodCameraRig::ZoomBy(float Delta)
{
	SetTargetArmLength(TargetArmLengthValue - Delta * ZoomStepCm);
}

void UBloodCameraRig::SetTargetArmLength(float NewLength)
{
	TargetArmLengthValue = FMath::Clamp(NewLength, MinArmLength, MaxArmLength);
}

void UBloodCameraRig::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
	const float NewLength = FMath::FInterpTo(TargetArmLength, TargetArmLengthValue, DeltaTime, ZoomSmoothSpeed);
	if (!FMath::IsNearlyEqual(NewLength, TargetArmLength, 0.05f))
	{
		TargetArmLength = NewLength;
	}
}
