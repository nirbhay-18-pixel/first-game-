// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "Environment/BloodEnvironmentController.h"
#include "BloodWorld.h"
#include "SaveSystem/BloodSaveSubsystem.h"
#include "Audio/BloodAudioStatics.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SceneComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/LightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/AudioComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Kismet/GameplayStatics.h"
#include "EngineUtils.h"

// ---------------------------------------------------------------- UBloodRainComponent

UBloodRainComponent::UBloodRainComponent()
{
	PrimaryComponentTick.bCanEverTick = true;
	RainMesh = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("RainMesh"));
	RainMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	RainMesh->SetCastShadow(false);
	if (UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")))
	{
		RainMesh->SetStaticMesh(Cube);
	}
	const int32 DropCount = 1200;
	DropOffsets.Reserve(DropCount);
	DropSpeeds.Reserve(DropCount);
	for (int32 i = 0; i < DropCount; ++i)
	{
		DropOffsets.Add(FVector(FMath::FRandRange(-3000.0f, 3000.0f), FMath::FRandRange(-3000.0f, 3000.0f), FMath::FRandRange(0.0f, 2600.0f)));
		DropSpeeds.Add(FMath::FRandRange(1600.0f, 2300.0f));
	}
	SetComponentTickEnabled(false);
}

void UBloodRainComponent::BeginPlay()
{
	Super::BeginPlay();
	if (RainMesh && GetOwner() && GetOwner()->GetRootComponent())
	{
		RainMesh->AttachToComponent(GetOwner()->GetRootComponent(), FAttachmentTransformRules::KeepRelativeTransform);
		RainMesh->SetVisibility(false);
	}
}

void UBloodRainComponent::SetRainIntensity(float NewIntensity)
{
	Intensity = FMath::Clamp(NewIntensity, 0.0f, 1.0f);
	SetComponentTickEnabled(Intensity > 0.01f);
	if (RainMesh)
	{
		RainMesh->SetVisibility(Intensity > 0.01f);
	}
}

void UBloodRainComponent::SetWindVector(const FVector& WindCmS)
{
	WindVectorCmS = WindCmS;
}

void UBloodRainComponent::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
	if (!RainMesh || Intensity <= 0.01f)
	{
		return;
	}
	CenterRefreshTimer -= DeltaTime;
	if (CenterRefreshTimer <= 0.0f)
	{
		CenterRefreshTimer = 0.5f;
		if (!CachedPlayer.IsValid())
		{
			CachedPlayer = UGameplayStatics::GetPlayerCharacter(this, 0);
		}
		if (CachedPlayer.IsValid())
		{
			Center = CachedPlayer->GetActorLocation();
		}
	}
	const int32 ActiveCount = FMath::RoundToInt(Intensity * (float)DropOffsets.Num());
	const FQuat Identity(FRotator::ZeroRotator);
	const float StreakScale = 0.5f + Intensity * 0.7f;
	for (int32 i = 0; i < DropOffsets.Num(); ++i)
	{
		FVector& Offset = DropOffsets[i];
		Offset.Z -= DropSpeeds[i] * DeltaTime;
		Offset.X += WindVectorCmS.X * DeltaTime * 0.25f;
		Offset.Y += WindVectorCmS.Y * DeltaTime * 0.25f;
		if (Offset.Z < -100.0f)
		{
			Offset.Z = 2600.0f;
			Offset.X = FMath::FRandRange(-3000.0f, 3000.0f);
			Offset.Y = FMath::FRandRange(-3000.0f, 3000.0f);
		}
		if (i >= ActiveCount)
		{
			continue;
		}
		const FVector WorldPos = Center + Offset;
		const FTransform Transform(Identity, WorldPos, FVector(0.02f, 0.02f, StreakScale));
		RainMesh->UpdateInstanceTransform(i, Transform, true, false, true);
	}
	RainMesh->MarkRenderStateDirty();
}

// ---------------------------------------------------------------- ABloodEnvironmentController

ABloodEnvironmentController::ABloodEnvironmentController()
{
	PrimaryActorTick.bCanEverTick = true;
	WorldHour = StartHour;

	USceneComponent* Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	SetRootComponent(Root);

	Rain = CreateDefaultSubobject<UBloodRainComponent>(TEXT("Rain"));

	RainAudio = CreateDefaultSubobject<UAudioComponent>(TEXT("RainAudio"));
	RainAudio->SetupAttachment(Root);
	RainAudio->bAutoActivate = false;

	WindAudio = CreateDefaultSubobject<UAudioComponent>(TEXT("WindAudio"));
	WindAudio->SetupAttachment(Root);
	WindAudio->bAutoActivate = false;
}

ADirectionalLight* ABloodEnvironmentController::FindTaggedLight(const TCHAR* Tag) const
{
	if (!GetWorld())
	{
		return nullptr;
	}
	for (TActorIterator<ADirectionalLight> It(GetWorld()); It; ++It)
	{
		if (It->ActorHasTag(Tag))
		{
			return *It;
		}
	}
	return nullptr;
}

AActor* ABloodEnvironmentController::SpawnEngineActor(const TCHAR* ClassPath, const FRotator& Rotation)
{
	UClass* ActorClass = LoadObject<UClass>(nullptr, ClassPath);
	if (!ActorClass || !GetWorld())
	{
		UE_LOG(LogBloodWorld, Warning, TEXT("Environment: could not load %s"), ClassPath);
		return nullptr;
	}
	const FVector SpawnLoc = FVector::ZeroVector;
	return GetWorld()->SpawnActor(ActorClass, &SpawnLoc, &Rotation);
}

void ABloodEnvironmentController::FindOrSpawnSkyActors()
{
	SunLight = FindTaggedLight(TEXT("BloodSun"));
	if (!SunLight.IsValid() && GetWorld())
	{
		for (TActorIterator<ADirectionalLight> It(GetWorld()); It; ++It)
		{
			SunLight = *It;
			break;
		}
	}
	if (!SunLight.IsValid())
	{
		SunLight = GetWorld() ? GetWorld()->SpawnActor<ADirectionalLight>(FVector::ZeroVector, FRotator(-45.0f, 0.0f, 0.0f)) : nullptr;
	}
	if (SunLight.IsValid())
	{
		SunLight->Tags.AddUnique(FName(TEXT("BloodSun")));
		if (ULightComponent* Light = SunLight->GetLightComponent())
		{
			Light->SetMobility(EComponentMobility::Movable);
			Light->SetCastShadows(true);
		}
		if (UDirectionalLightComponent* DirLight = Cast<UDirectionalLightComponent>(SunLight->GetLightComponent()))
		{
			DirLight->bAtmosphereSunLight = true;
			DirLight->AtmosphereSunLightIndex = 0;
		}
	}

	MoonLight = FindTaggedLight(TEXT("BloodMoon"));
	if (!MoonLight.IsValid() && GetWorld())
	{
		MoonLight = GetWorld()->SpawnActor<ADirectionalLight>(FVector::ZeroVector, FRotator(35.0f, 180.0f, 0.0f));
	}
	if (MoonLight.IsValid())
	{
		MoonLight->Tags.AddUnique(FName(TEXT("BloodMoon")));
		if (ULightComponent* Light = MoonLight->GetLightComponent())
		{
			Light->SetMobility(EComponentMobility::Movable);
			Light->SetCastShadows(false);
			Light->SetLightColor(FLinearColor(0.55f, 0.65f, 0.95f));
		}
		if (UDirectionalLightComponent* DirLight = Cast<UDirectionalLightComponent>(MoonLight->GetLightComponent()))
		{
			DirLight->bAtmosphereSunLight = true;
			DirLight->AtmosphereSunLightIndex = 1;
		}
	}

	{
		bool bHasSkyAtmosphere = false;
		if (GetWorld())
		{
			for (TActorIterator<AActor> It(GetWorld()); It; ++It)
			{
				if (It->GetClass()->GetName() == TEXT("SkyAtmosphere"))
				{
					bHasSkyAtmosphere = true;
					break;
				}
			}
		}
		if (!bHasSkyAtmosphere)
		{
			SpawnEngineActor(TEXT("/Script/Engine.SkyAtmosphere"), FRotator::ZeroRotator);
		}
	}

	if (GetWorld())
	{
		for (TActorIterator<AActor> It(GetWorld()); It; ++It)
		{
			if (It->GetClass()->GetName() == TEXT("ExponentialHeightFog"))
			{
				HeightFog = It->GetComponentByClass<UExponentialHeightFogComponent>();
				break;
			}
		}
	}
	if (!HeightFog.IsValid())
	{
		if (AActor* FogActor = SpawnEngineActor(TEXT("/Script/Engine.ExponentialHeightFog"), FRotator::ZeroRotator))
		{
			HeightFog = FogActor->GetComponentByClass<UExponentialHeightFogComponent>();
		}
	}

	if (GetWorld())
	{
		for (TActorIterator<AActor> It(GetWorld()); It; ++It)
		{
			if (USkyLightComponent* Sky = It->GetComponentByClass<USkyLightComponent>())
			{
				SkyLight = Sky;
				break;
			}
		}
	}
	if (!SkyLight.IsValid())
	{
		if (AActor* SkyActor = SpawnEngineActor(TEXT("/Script/Engine.SkyLight"), FRotator::ZeroRotator))
		{
			SkyLight = SkyActor->GetComponentByClass<USkyLightComponent>();
		}
	}
	if (SkyLight.IsValid())
	{
		SkyLight->SetMobility(EComponentMobility::Movable);
	}

	if (RainAudio && RainLoopSound)
	{
		RainAudio->SetSound(RainLoopSound);
	}
	if (WindAudio && WindLoopSound)
	{
		WindAudio->SetSound(WindLoopSound);
	}
}

void ABloodEnvironmentController::BeginPlay()
{
	Super::BeginPlay();
	if (const UBloodGameSettings* Settings = GetDefault<UBloodGameSettings>())
	{
		DayLengthMinutes = Settings->DayLengthMinutes;
	}
	WorldHour = StartHour;
	FindOrSpawnSkyActors();
	CachedPlayer = UGameplayStatics::GetPlayerCharacter(this, 0);
	UE_LOG(LogBloodWorld, Log, TEXT("Environment controller ready (hour=%.2f day=%.1fmin)"), WorldHour, DayLengthMinutes);
}

void ABloodEnvironmentController::SetWorldHour(float NewHour)
{
	WorldHour = FMath::Fmod(FMath::Abs(NewHour), 24.0f);
}

void ABloodEnvironmentController::ForceWeather(EBloodWeather NewWeather)
{
	Weather = NewWeather;
	WeatherTimer = FMath::FRandRange(45.0f, 120.0f);
	OnWeatherChanged.Broadcast(Weather);
}

void ABloodEnvironmentController::UpdateWeather(float DeltaSeconds)
{
	WeatherTimer -= DeltaSeconds;
	if (WeatherTimer <= 0.0f)
	{
		WeatherTimer = FMath::FRandRange(50.0f, 150.0f);
		// Weighted transitions: mostly stay nearby, storms are reachable but uncommon.
		static const float Weights[4][4] = {
			{ 55.0f, 30.0f, 12.0f, 3.0f },  // from Clear
			{ 30.0f, 40.0f, 22.0f, 8.0f },  // from Cloudy
			{ 15.0f, 30.0f, 35.0f, 20.0f }, // from Rain
			{ 10.0f, 25.0f, 35.0f, 30.0f }, // from Storm
		};
		const int32 From = (int32)Weather;
		float Sum = 0.0f;
		for (int32 i = 0; i < 4; ++i) Sum += Weights[From][i];
		float Roll = FMath::FRandRange(0.0f, Sum);
		int32 To = From;
		for (int32 i = 0; i < 4; ++i)
		{
			Roll -= Weights[From][i];
			if (Roll <= 0.0f) { To = i; break; }
		}
		if ((EBloodWeather)To != Weather)
		{
			Weather = (EBloodWeather)To;
			OnWeatherChanged.Broadcast(Weather);
			UE_LOG(LogBloodWorld, Log, TEXT("Weather -> %d"), (int32)Weather);
		}
	}

	float TargetWetness = 0.0f;
	float TargetWind = 220.0f;
	switch (Weather)
	{
	case EBloodWeather::Cloudy: TargetWetness = 0.35f; TargetWind = 380.0f; break;
	case EBloodWeather::Rain: TargetWetness = 1.0f; TargetWind = 650.0f; break;
	case EBloodWeather::Storm: TargetWetness = 1.0f; TargetWind = 1500.0f; break;
	default: TargetWetness = 0.0f; TargetWind = 220.0f; break;
	}
	const float WetRate = Weather == EBloodWeather::Storm ? 1.0f / 25.0f : (Weather == EBloodWeather::Rain ? 1.0f / 60.0f : 1.0f / 180.0f);
	Wetness = FMath::FInterpTo(Wetness, TargetWetness, DeltaSeconds, WetRate * 3.0f);
	OnWetnessChanged.Broadcast(Wetness);
	WindSpeedCmS = FMath::FInterpTo(WindSpeedCmS, TargetWind, DeltaSeconds, 0.6f);
	WindYawDrift += DeltaSeconds * 0.8f;
	WindDirection = FRotator(0.0f, 35.0f + FMath::Sin(WindYawDrift * 0.13f) * 40.0f, 0.0f).Vector();

	if (UBloodRainComponent* RainComp = Rain.Get())
	{
		const float RainIntensity = Weather == EBloodWeather::Rain ? 0.75f : (Weather == EBloodWeather::Storm ? 1.0f : 0.0f);
		RainComp->SetRainIntensity(RainIntensity);
		RainComp->SetWindVector(GetWindVector());
	}

	// Thunderstorm lightning + sound (sparse, deterministic-ish rarity).
	ThunderFlash = FMath::Max(0.0f, ThunderFlash - DeltaSeconds * 3.0f);
	if (Weather == EBloodWeather::Storm && FMath::FRandRange(0.0f, 1.0f) < DeltaSeconds * 0.07f)
	{
		ThunderFlash = 1.0f;
		if (!CachedPlayer.IsValid())
		{
			CachedPlayer = UGameplayStatics::GetPlayerCharacter(this, 0);
		}
		if (CachedPlayer.IsValid() && ThunderSound)
		{
			BloodAudio::PlayAtLocation(this, ThunderSound, CachedPlayer->GetActorLocation(), 1.0f, FMath::FRandRange(0.85f, 1.05f));
		}
	}
}

void ABloodEnvironmentController::UpdateAudios()
{
	if (!RainAudio || !WindAudio)
	{
		return;
	}
	float SettingsGain = 1.0f;
	if (UGameInstance* GI = GetGameInstance())
	{
		if (UBloodSaveSubsystem* Saves = GI->GetSubsystem<UBloodSaveSubsystem>())
		{
			SettingsGain = Saves->GetMasterVolume() * Saves->GetAmbientVolume();
		}
	}
	const float RainVol = ((Weather == EBloodWeather::Rain) ? 0.5f : (Weather == EBloodWeather::Storm ? 0.85f : 0.0f)) * SettingsGain;
	const float WindVol = FMath::Clamp(WindSpeedCmS / 1600.0f, 0.08f, 0.8f) * SettingsGain;
	if (RainVol > 0.01f)
	{
		if (!RainAudio->IsPlaying() && RainLoopSound) RainAudio->Play();
		RainAudio->SetVolumeMultiplier(RainVol);
	}
	else if (RainAudio->IsPlaying())
	{
		RainAudio->FadeOut(1.5f, 0.0f);
	}
	if (WindVol > 0.01f)
	{
		if (!WindAudio->IsPlaying() && WindLoopSound) WindAudio->Play();
		WindAudio->SetVolumeMultiplier(WindVol);
	}
}

void ABloodEnvironmentController::UpdateSunMoon(float DeltaSeconds)
{
	const float DayFraction = (WorldHour - 6.0f) / 12.0f; // 0 sunrise, 0.5 noon, 1 sunset
	const float SunElevation = FMath::Sin(FMath::Clamp(DayFraction, -0.25f, 1.25f) * PI) * 62.0f;
	const float SunAzimuth = FMath::Lerp(-95.0f, 95.0f, FMath::Clamp(DayFraction, 0.0f, 1.0f)) + 180.0f;
	const bool bSunUp = DayFraction > -0.02f && DayFraction < 1.02f;

	float WeatherDim = 1.0f;
	switch (Weather)
	{
	case EBloodWeather::Cloudy: WeatherDim = 0.72f; break;
	case EBloodWeather::Rain: WeatherDim = 0.45f; break;
	case EBloodWeather::Storm: WeatherDim = 0.30f; break;
	default: WeatherDim = 1.0f; break;
	}

	const float DayFactor = bSunUp ? FMath::Clamp(FMath::Sin(FMath::Clamp(DayFraction, 0.0f, 1.0f) * PI) * 1.4f, 0.06f, 1.0f) : 0.0f;
	if (SunLight.IsValid())
	{
		ADirectionalLight* Sun = SunLight.Get();
		Sun->SetActorRotation(FRotator(-SunElevation, SunAzimuth, 0.0f));
		if (ULightComponent* Light = Sun->GetLightComponent())
		{
			const float FlashBonus = ThunderFlash * (Weather == EBloodWeather::Storm ? 6.0f : 0.0f);
			Light->SetIntensity((3.2f * DayFactor + FlashBonus) * WeatherDim + (bSunUp ? 0.0f : 0.0f));
			const float Warmth = FMath::Clamp(1.0f - FMath::Abs(SunElevation) / 45.0f, 0.0f, 1.0f);
			Light->SetLightColor(FMath::Lerp(FLinearColor(1.0f, 0.97f, 0.92f), FLinearColor(1.0f, 0.62f, 0.34f), Warmth * 0.85f));
		}
	}

	const float MoonFraction = FMath::Fmod(WorldHour + 12.0f, 24.0f);
	const float MoonDayFraction = (MoonFraction - 6.0f) / 12.0f;
	const float MoonElevation = FMath::Sin(FMath::Clamp(MoonDayFraction, -0.25f, 1.25f) * PI) * 55.0f;
	const float MoonAzimuth = FMath::Lerp(-95.0f, 95.0f, FMath::Clamp(MoonDayFraction, 0.0f, 1.0f)) + 180.0f;
	const float NightFactor = FMath::Clamp(1.0f - DayFactor, 0.0f, 1.0f);
	if (MoonLight.IsValid())
	{
		ADirectionalLight* Moon = MoonLight.Get();
		Moon->SetActorRotation(FRotator(-MoonElevation, MoonAzimuth, 0.0f));
		if (ULightComponent* Light = Moon->GetLightComponent())
		{
			Light->SetIntensity(0.55f * NightFactor * WeatherDim);
		}
	}

	if (SkyLight.IsValid())
	{
		SkyLight->SetIntensity(FMath::Lerp(0.22f, 1.0f, DayFactor) * (0.55f + 0.45f * WeatherDim));
	}

	if (HeightFog.IsValid())
	{
		UExponentialHeightFogComponent* Fog = HeightFog.Get();
		float Density = 0.0045f;
		switch (Weather)
		{
		case EBloodWeather::Cloudy: Density = 0.0075f; break;
		case EBloodWeather::Rain: Density = 0.013f; break;
		case EBloodWeather::Storm: Density = 0.019f; break;
		default: Density = 0.0045f; break;
		}
		Density += NightFactor * 0.002f;
		Fog->SetFogDensity(FMath::FInterpTo(Fog->FogDensity, Density, DeltaSeconds, 0.8f));
		Fog->SetFogHeightFalloff(0.18f);
		const FColor FogColor = (Weather == EBloodWeather::Clear || Weather == EBloodWeather::Cloudy)
			? FColor(170, 185, 205)
			: FColor(108, 118, 132);
		Fog->SetFogInscatteringColor(FogColor);
	}
}

void ABloodEnvironmentController::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (DeltaSeconds <= 0.0f)
	{
		return;
	}
	const float HoursPerSecond = 24.0f / (DayLengthMinutes * 60.0f);
	WorldHour = FMath::Fmod(WorldHour + HoursPerSecond * DeltaSeconds, 24.0f);
	UpdateWeather(DeltaSeconds);
	UpdateSunMoon(DeltaSeconds);
	AudioTimer -= DeltaSeconds;
	if (AudioTimer <= 0.0f)
	{
		AudioTimer = 0.5f;
		UpdateAudios();
	}
}
