// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// Environment module: day/night cycle (sun + moon + sky), weather state machine
// (clear/cloudy/rain/storm), fog, instanced rain, thunder, wetness factor for
// materials, wind, and weather-driven ambient audio. Finds level actors by tag
// (BloodSun/BloodMoon) or spawns them, so an empty test level still gets sky+light.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Core/BloodTypes.h"
#include "BloodEnvironmentController.generated.h"

class ADirectionalLight;
class UExponentialHeightFogComponent;
class USkyLightComponent;
class UAudioComponent;
class UBloodRainComponent;

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnBloodWeatherChanged, EBloodWeather, NewWeather);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnBloodWetnessChanged, float, NewWetness);

UCLASS(Blueprintable)
class BLOODWORLD_API ABloodEnvironmentController : public AActor
{
	GENERATED_BODY()

public:
	ABloodEnvironmentController();

	virtual void Tick(float DeltaSeconds) override;

	UFUNCTION(BlueprintPure, Category = "Blood|Environment")
	float GetWorldHour() const { return WorldHour; }

	UFUNCTION(BlueprintPure, Category = "Blood|Environment")
	EBloodWeather GetWeather() const { return Weather; }

	UFUNCTION(BlueprintPure, Category = "Blood|Environment")
	float GetWetness() const { return Wetness; }

	UFUNCTION(BlueprintPure, Category = "Blood|Environment")
	float GetWindSpeed() const { return WindSpeedCmS; }

	UFUNCTION(BlueprintPure, Category = "Blood|Environment")
	FVector GetWindVector() const { return WindDirection * WindSpeedCmS; }

	UFUNCTION(BlueprintCallable, Category = "Blood|Environment")
	void ForceWeather(EBloodWeather NewWeather);

	UFUNCTION(BlueprintCallable, Category = "Blood|Environment")
	void SetWorldHour(float NewHour);

	UPROPERTY(BlueprintAssignable, Category = "Blood|Environment")
	FOnBloodWeatherChanged OnWeatherChanged;

	UPROPERTY(BlueprintAssignable, Category = "Blood|Environment")
	FOnBloodWetnessChanged OnWetnessChanged;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Environment", meta = (ClampMin = "0.0", ClampMax = "24.0"))
	float StartHour = 10.0f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Blood|Environment", meta = (ClampMin = "2.0"))
	float DayLengthMinutes = 20.0f;

	UPROPERTY(EditAnywhere, Category = "Blood|Environment|Audio")
	USoundBase* RainLoopSound = nullptr;

	UPROPERTY(EditAnywhere, Category = "Blood|Environment|Audio")
	USoundBase* WindLoopSound = nullptr;

	UPROPERTY(EditAnywhere, Category = "Blood|Environment|Audio")
	USoundBase* ThunderSound = nullptr;

protected:
	virtual void BeginPlay() override;

private:
	void FindOrSpawnSkyActors();
	void UpdateSunMoon(float DeltaSeconds);
	void UpdateWeather(float DeltaSeconds);
	void UpdateAudios();
	ADirectionalLight* FindTaggedLight(const TCHAR* Tag) const;
	AActor* SpawnEngineActor(const TCHAR* ClassPath, const FRotator& Rotation);

	TWeakObjectPtr<ADirectionalLight> SunLight;
	TWeakObjectPtr<ADirectionalLight> MoonLight;
	TWeakObjectPtr<UExponentialHeightFogComponent> HeightFog;
	TWeakObjectPtr<USkyLightComponent> SkyLight;
	TWeakObjectPtr<UBloodRainComponent> Rain;

	UPROPERTY()
	UAudioComponent* RainAudio = nullptr;

	UPROPERTY()
	UAudioComponent* WindAudio = nullptr;

	TWeakObjectPtr<AActor> CachedPlayer;
	float WorldHour = 10.0f;
	EBloodWeather Weather = EBloodWeather::Clear;
	float WeatherTimer = 60.0f;
	float Wetness = 0.0f;
	float WindSpeedCmS = 200.0f;
	FVector WindDirection = FVector::ForwardVector;
	float WindYawDrift = 0.0f;
	float ThunderFlash = 0.0f;
	float AudioTimer = 0.0f;
};

UCLASS(ClassGroup = Blood, meta = (BlueprintSpawnableComponent))
class BLOODWORLD_API UBloodRainComponent : public UActorComponent
{
	GENERATED_BODY()

public:
	UBloodRainComponent();

	virtual void BeginPlay() override;
	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	UFUNCTION(BlueprintCallable, Category = "Blood|Environment")
	void SetRainIntensity(float NewIntensity);

	UFUNCTION(BlueprintCallable, Category = "Blood|Environment")
	void SetWindVector(const FVector& WindCmS);

private:
	UPROPERTY()
	UInstancedStaticMeshComponent* RainMesh = nullptr;

	TArray<FVector> DropOffsets;
	TArray<float> DropSpeeds;
	float Intensity = 0.0f;
	FVector WindVectorCmS = FVector::ZeroVector;
	TWeakObjectPtr<AActor> CachedPlayer;
	float CenterRefreshTimer = 0.0f;
	FVector Center = FVector::ZeroVector;
};
