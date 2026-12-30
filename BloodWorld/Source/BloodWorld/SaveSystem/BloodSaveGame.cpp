// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "SaveSystem/BloodSaveGame.h"

namespace
{
	uint32 Fnv1a(const FString& Text)
	{
		uint32 Hash = 2166136261u;
		for (const TCHAR Ch : Text)
		{
			Hash ^= (uint32)Ch;
			Hash *= 16777619u;
		}
		return Hash;
	}

	FString BuildPayload(const UBloodSaveGame& Save)
	{
		FString ItemsText;
		for (const TPair<FName, int32>& Pair : Save.Items)
		{
			ItemsText += FString::Printf(TEXT("%s:%d;"), *Pair.Key.ToString(), Pair.Value);
		}
		FString MissionsText;
		for (const FString& Id : Save.CompletedMissionIds)
		{
			MissionsText += Id + TEXT(";");
		}
		return FString::Printf(TEXT("v%d|%s|%.1f|%.1f|%d|%s|%d|%s|%.2f|%d|%.2f|%.2f|%.2f|%.2f|%d"),
			Save.SaveVersion, *Save.PlayerTransform.ToString(), Save.Health, Save.Stamina, Save.Money,
			*ItemsText, Save.MissionIndex, *MissionsText, Save.WorldHour, Save.Weather,
			Save.MasterVolume, Save.MusicVolume, Save.AmbientVolume, (float)Save.QualityPreset, Save.bInvertY ? 1 : 0);
	}
}

void UBloodSaveGame::RefreshChecksum()
{
	Checksum = FString::Printf(TEXT("%08x"), Fnv1a(BuildPayload(*this)));
}

bool UBloodSaveGame::Validate(FString& OutReason) const
{
	if (SaveVersion != CurrentSaveVersion)
	{
		OutReason = FString::Printf(TEXT("Save version %d is incompatible with this build (expected %d). Start a new game."), SaveVersion, CurrentSaveVersion);
		return false;
	}
	if (Checksum != FString::Printf(TEXT("%08x"), Fnv1a(BuildPayload(*this))))
	{
		OutReason = TEXT("Save data failed its integrity check (corrupted or tampered). The slot was not loaded.");
		return false;
	}
	return true;
}
