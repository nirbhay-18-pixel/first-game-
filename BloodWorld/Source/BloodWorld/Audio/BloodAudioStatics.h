// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// Audio module helpers. All audible content (footstep surfaces, engine loops, rain,
// thunder, UI clicks) is assigned in the editor as SoundBase assets; helpers here
// no-op safely when nothing is assigned, so gameplay never depends on audio assets.

#pragma once

#include "CoreMinimal.h"
#include "Kismet/GameplayStatics.h"
#include "Sound/SoundBase.h"
#include "PhysicalMaterials/PhysicalMaterial.h"

namespace BloodAudio
{
	/** Play a one-shot at a location if a sound was assigned. Returns true if played. */
	inline bool PlayAtLocation(const UObject* WorldContextObject, USoundBase* Sound, const FVector& Location, float Volume = 1.0f, float Pitch = 1.0f)
	{
		if (!WorldContextObject || !Sound)
		{
			return false;
		}
		UGameplayStatics::PlaySoundAtLocation(WorldContextObject, Sound, Location, Volume, Pitch, 0.0f);
		return true;
	}

	/** Surface name for footstep lookup, e.g. "SurfaceType1" for default, water/wood from PhysMats. */
	inline FName SurfaceNameFromHit(const FHitResult& Hit)
	{
		if (Hit.PhysMaterial.IsValid())
		{
			return FName(*UEnum::GetValueAsString(Hit.PhysMaterial->SurfaceType));
		}
		return NAME_None;
	}
}
