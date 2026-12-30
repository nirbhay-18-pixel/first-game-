// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// Core: game mode wiring (pawn/controller/HUD classes), world-loader spawn before
// first login, player-start fallback to the BloodCore spawn point, settings boot.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "BloodGameMode.generated.h"

UCLASS(Config = Game)
class BLOODWORLD_API ABloodGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	ABloodGameMode();

	virtual void PreBeginPlay() override;
	virtual void BeginPlay() override;
	virtual AActor* ChoosePlayerStart(AController* Player) override;
};
