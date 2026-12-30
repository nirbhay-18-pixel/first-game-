// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "AI/BloodSteeringComponent.h"

UBloodSteeringComponent::UBloodSteeringComponent()
{
	PrimaryComponentTick.bCanEverTick = false;
}

FVector UBloodSteeringComponent::SeekVelocity(const FVector& Target, float MaxSpeed) const
{
	const AActor* Owner = GetOwner();
	if (!Owner || MaxSpeed <= 0.0f)
	{
		return FVector::ZeroVector;
	}
	FVector Dir = Target - Owner->GetActorLocation();
	Dir.Z = 0.0f;
	const float Dist = Dir.Size();
	if (Dist <= KINDA_SMALL_NUMBER)
	{
		return FVector::ZeroVector;
	}
	return Dir.GetSafeNormal() * MaxSpeed;
}

FVector UBloodSteeringComponent::ArriveVelocity(const FVector& Target, float MaxSpeed, float SlowRadius) const
{
	const AActor* Owner = GetOwner();
	if (!Owner || MaxSpeed <= 0.0f)
	{
		return FVector::ZeroVector;
	}
	FVector Dir = Target - Owner->GetActorLocation();
	Dir.Z = 0.0f;
	const float Dist = Dir.Size();
	if (Dist <= KINDA_SMALL_NUMBER)
	{
		return FVector::ZeroVector;
	}
	const float Speed = Dist >= SlowRadius ? MaxSpeed : MaxSpeed * (Dist / FMath::Max(SlowRadius, 1.0f));
	return Dir.GetSafeNormal() * Speed;
}

FVector UBloodSteeringComponent::FleeVelocity(const FVector& Threat, float MaxSpeed, float PanicRadius) const
{
	const AActor* Owner = GetOwner();
	if (!Owner || MaxSpeed <= 0.0f)
	{
		return FVector::ZeroVector;
	}
	FVector Away = Owner->GetActorLocation() - Threat;
	Away.Z = 0.0f;
	const float Dist = Away.Size();
	if (Dist <= KINDA_SMALL_NUMBER || Dist >= PanicRadius)
	{
		return FVector::ZeroVector;
	}
	const float Weight = 1.0f - (Dist / PanicRadius);
	return Away.GetSafeNormal() * MaxSpeed * FMath::Clamp(Weight * 1.5f, 0.0f, 1.0f);
}

FVector UBloodSteeringComponent::CombineVelocities(const TArray<FVector>& Velocities, const TArray<float>& Weights, float MaxSpeed) const
{
	FVector Sum = FVector::ZeroVector;
	const int32 Count = FMath::Min(Velocities.Num(), Weights.Num());
	for (int32 i = 0; i < Count; ++i)
	{
		Sum += Velocities[i] * Weights[i];
	}
	if (Sum.SizeSquared() > FMath::Square(MaxSpeed))
	{
		Sum = Sum.GetSafeNormal() * MaxSpeed;
	}
	return Sum;
}
