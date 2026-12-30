// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// SaveSystem module: versioned, checksummed save-game payload + GameInstance subsystem
// that owns slots (1-3 gameplay, plus a dedicated settings slot), validation, and
// apply-on-load. Corrupt/incompatible saves are rejected with a reason, never partially applied.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "BloodSaveGame.generated.h"

UCLASS()
class BLOODWORLD_API UBloodSaveGame : public USaveGame
{
	GENERATED_BODY()

public:
	/** Bump when the layout changes incompatibly; old saves are then rejected honestly. */
	static constexpr int32 CurrentSaveVersion = 1;

	UPROPERTY()
	int32 SaveVersion = CurrentSaveVersion;

	UPROPERTY()
	FString SlotName;

	UPROPERTY()
	FString SavedAtIso8601;

	// Player
	UPROPERTY()
	FTransform PlayerTransform = FTransform::Identity;

	UPROPERTY()
	float Health = 100.0f;

	UPROPERTY()
	float Stamina = 100.0f;

	UPROPERTY()
	int32 Money = 0;

	UPROPERTY()
	TMap<FName, int32> Items;

	// Progression
	UPROPERTY()
	int32 MissionIndex = 0;

	UPROPERTY()
	TArray<FString> CompletedMissionIds;

	UPROPERTY()
	TArray<FString> DiscoveredLocations;

	// World
	UPROPERTY()
	float WorldHour = 10.0f;

	UPROPERTY()
	int32 Weather = 0; // EBloodWeather as int32

	// Settings (also stored in the dedicated settings slot)
	UPROPERTY()
	int32 QualityPreset = 2;

	UPROPERTY()
	float MasterVolume = 1.0f;

	UPROPERTY()
	float MusicVolume = 1.0f;

	UPROPERTY()
	float AmbientVolume = 1.0f;

	UPROPERTY()
	bool bInvertY = false;

	/** FNV-1a (hex) over the gameplay fields above; verified on load. */
	UPROPERTY()
	FString Checksum;

	/** Recompute and store Checksum from current field values. */
	void RefreshChecksum();

	/** True when version matches and checksum verifies. */
	bool Validate(FString& OutReason) const;
};
