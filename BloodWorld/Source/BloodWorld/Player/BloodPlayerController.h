// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// Player module (controller): owns main-menu / pause-menu widgets, input modes,
// game pause, and the legacy "Pause" action from DefaultInput.ini.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "BloodPlayerController.generated.h"

class UBloodMainMenuWidget;
class UBloodPauseMenuWidget;

UCLASS(Config = Game)
class BLOODWORLD_API ABloodPlayerController : public APlayerController
{
	GENERATED_BODY()

public:
	virtual void BeginPlay() override;
	virtual void SetupInputComponent() override;

	UFUNCTION(BlueprintCallable, Category = "Blood|UI")
	void ShowMainMenu();

	UFUNCTION(BlueprintCallable, Category = "Blood|UI")
	void HideMainMenu();

	UFUNCTION(BlueprintPure, Category = "Blood|UI")
	bool IsMainMenuVisible() const { return bMenuVisible; }

	UFUNCTION(BlueprintCallable, Category = "Blood|UI")
	void TogglePause();

private:
	UFUNCTION()
	void HandleGameStarted();

	UFUNCTION()
	void HandleResumeRequested();

	UFUNCTION()
	void HandleQuitToMenuRequested();

	UPROPERTY()
	UBloodMainMenuWidget* MainMenu = nullptr;

	UPROPERTY()
	UBloodPauseMenuWidget* PauseMenu = nullptr;

	bool bMenuVisible = false;
	bool bPaused = false;
};
