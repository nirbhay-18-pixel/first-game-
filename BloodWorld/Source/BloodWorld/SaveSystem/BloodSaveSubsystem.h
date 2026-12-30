// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "BloodSaveSubsystem.generated.h"

class UBloodSaveGame;

DECLARE_DYNAMIC_MULTICAST_DELEGATE(FOnBloodSaveCompleted);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnBloodSettingsChanged, int32, QualityPreset);

/**
 * Owns save slots + settings for the running game.
 * Slots: "BloodSlot1".."BloodSlot3" (gameplay), "BloodSettings" (settings only).
 */
UCLASS()
class BLOODWORLD_API UBloodSaveSubsystem : public UGameInstanceSubsystem
{
	GENERATED_BODY()

public:
	static constexpr const TCHAR* SettingsSlotName = TEXT("BloodSettings");

	UFUNCTION(BlueprintCallable, Category = "Blood|Save")
	bool SaveToSlot(const FString& SlotName, FString& OutReason);

	UFUNCTION(BlueprintCallable, Category = "Blood|Save")
	bool LoadFromSlot(const FString& SlotName, FString& OutReason);

	UFUNCTION(BlueprintCallable, Category = "Blood|Save")
	bool SlotExists(const FString& SlotName) const;

	UFUNCTION(BlueprintCallable, Category = "Blood|Save")
	void DeleteSlot(const FString& SlotName);

	/** Human-readable slot summary for menus: "Empty" or "Saved <date> - $<money>, mission <n>". */
	UFUNCTION(BlueprintCallable, Category = "Blood|Save")
	FString DescribeSlot(const FString& SlotName) const;

	UFUNCTION(BlueprintPure, Category = "Blood|Save")
	bool HasAnySave() const;

	/** Gameplay slot names 1..3 (index 0 => "BloodSlot1"). */
	static FString GameplaySlotName(int32 Index1To3);

	// Settings (persisted in the settings slot; applied immediately)
	UFUNCTION(BlueprintCallable, Category = "Blood|Settings")
	void ApplySettings(int32 QualityPreset, float MasterVolume, float MusicVolume, float AmbientVolume, bool bInvertY);

	UFUNCTION(BlueprintCallable, Category = "Blood|Settings")
	void LoadSettingsOnBoot();

	UFUNCTION(BlueprintPure, Category = "Blood|Settings")
	float GetMasterVolume() const { return StoredMasterVolume; }

	UFUNCTION(BlueprintPure, Category = "Blood|Settings")
	float GetAmbientVolume() const { return StoredAmbientVolume; }

	UFUNCTION(BlueprintPure, Category = "Blood|Settings")
	float GetMusicVolume() const { return StoredMusicVolume; }

	UFUNCTION(BlueprintPure, Category = "Blood|Settings")
	bool GetInvertY() const { return StoredInvertY; }

	UFUNCTION(BlueprintPure, Category = "Blood|Settings")
	int32 GetQualityPreset() const { return StoredQualityPreset; }

	UPROPERTY(BlueprintAssignable, Category = "Blood|Save")
	FOnBloodSaveCompleted OnSaveCompleted;

	UPROPERTY(BlueprintAssignable, Category = "Blood|Settings")
	FOnBloodSettingsChanged OnSettingsChanged;

private:
	UBloodSaveGame* LoadRawSave(const FString& SlotName) const;
	void CollectFromWorld(UBloodSaveGame* Save) const;
	bool ApplyToWorld(const UBloodSaveGame& Save, FString& OutReason);

	float StoredMasterVolume = 1.0f;
	float StoredMusicVolume = 1.0f;
	float StoredAmbientVolume = 1.0f;
	bool StoredInvertY = false;
	int32 StoredQualityPreset = 2;
};
