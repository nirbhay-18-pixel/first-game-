// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// Shared enums + interaction contract for all BLOODWORLD modules.

#pragma once

#include "CoreMinimal.h"
#include "Engine/DeveloperSettings.h"
#include "BloodTypes.generated.h"

UENUM(BlueprintType)
enum class EBloodMovementState : uint8
{
	Idle,
	Walking,
	Running,
	Sprinting,
	Crouching,
	Jumping,
	Falling,
	Swimming,
	Driving,
};

UENUM(BlueprintType)
enum class EBloodWeather : uint8
{
	Clear,
	Cloudy,
	Rain,
	Storm,
};

UENUM(BlueprintType)
enum class EBloodNPCRole : uint8
{
	Pedestrian,
	Shopkeeper,
	Villager,
	MarketGuide,
	Wildlife,
};

UENUM(BlueprintType)
enum class EBloodVehicleKind : uint8
{
	None,
	Car,
	Motorcycle,
};

/**
 * Anything the player can interact with (shops, petrol pumps, NPCs, vehicles, pickups).
 * Implement in C++ with *_Implementation overrides or in Blueprint.
 */
UINTERFACE(MinimalAPI, BlueprintType, meta = (CannotImplementInterfaceInBlueprint))
class UBloodInteractable : public UInterface
{
	GENERATED_BODY()
};

class IBloodInteractable
{
	GENERATED_BODY()

public:
	/** Called when the player interacts (E). Interactor is the player pawn. */
	UFUNCTION(BlueprintNativeEvent, BlueprintCallable, Category = "Blood|Interaction")
	void Interact(AActor* Interactor);
	virtual void Interact_Implementation(AActor* Interactor) {}

	/** Short prompt shown in the HUD when focused, e.g. "E - Talk". Empty = no prompt. */
	UFUNCTION(BlueprintNativeEvent, BlueprintCallable, Category = "Blood|Interaction")
	FText GetInteractionPrompt();
	virtual FText GetInteractionPrompt_Implementation() { return FText::GetEmpty(); }
};

/** Project settings (Project Settings > Game > BLOODWORLD). Backed by DefaultGame.ini. */
UCLASS(Config = Game, defaultconfig, meta = (DisplayName = "BLOODWORLD"))
class BLOODWORLD_API UBloodGameSettings : public UDeveloperSettings
{
	GENERATED_BODY()

public:
	/** Path of the BloodCore world-data file, relative to the project Content directory. */
	UPROPERTY(EditAnywhere, Config, Category = "BloodWorld|World")
	FString BloodWorldDataRelativePath = TEXT("BloodCore/world.json");

	/** 0=Low 1=Medium-Low 2=Medium 3=High 4=Epic. Applied on boot and from Settings. */
	UPROPERTY(EditAnywhere, Config, Category = "BloodWorld|Graphics", meta = (ClampMin = "0", ClampMax = "4"))
	int32 DefaultQualityPreset = 2;

	/** Length of a full 24h day in real-time minutes. */
	UPROPERTY(EditAnywhere, Config, Category = "BloodWorld|World", meta = (ClampMin = "2.0"))
	float DayLengthMinutes = 20.0f;

	/** Show the main menu widget at game start (false = drop straight into the world). */
	UPROPERTY(EditAnywhere, Config, Category = "BloodWorld|UI")
	bool bShowMainMenuOnStart = true;
};
