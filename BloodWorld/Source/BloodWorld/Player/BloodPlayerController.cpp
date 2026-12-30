// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "Player/BloodPlayerController.h"
#include "BloodWorld.h"
#include "UI/BloodMenus.h"
#include "Core/BloodTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Engine/World.h"

void ABloodPlayerController::BeginPlay()
{
	Super::BeginPlay();
	if (const UBloodGameSettings* Settings = GetDefault<UBloodGameSettings>())
	{
		if (Settings->bShowMainMenuOnStart)
		{
			ShowMainMenu();
		}
	}
}

void ABloodPlayerController::SetupInputComponent()
{
	Super::SetupInputComponent();
	InputComponent->BindAction(TEXT("Pause"), IE_Pressed, this, &ABloodPlayerController::TogglePause);
}

void ABloodPlayerController::ShowMainMenu()
{
	if (!MainMenu)
	{
		MainMenu = CreateWidget<UBloodMainMenuWidget>(this, UBloodMainMenuWidget::StaticClass());
		if (MainMenu)
		{
			MainMenu->OnGameStarted.AddDynamic(this, &ABloodPlayerController::HandleGameStarted);
		}
	}
	if (!MainMenu)
	{
		return;
	}
	MainMenu->AddToViewport(10);
	MainMenu->RefreshSlotTexts();
	FInputModeUIOnly InputMode;
	InputMode.SetWidgetToFocus(MainMenu->TakeWidget());
	SetInputMode(InputMode);
	bShowMouseCursor = true;
	SetIgnoreMoveInput(true);
	SetIgnoreLookInput(true);
	bMenuVisible = true;
	UE_LOG(LogBloodWorld, Log, TEXT("Main menu shown."));
}

void ABloodPlayerController::HideMainMenu()
{
	if (MainMenu)
	{
		MainMenu->RemoveFromParent();
	}
	SetIgnoreMoveInput(false);
	SetIgnoreLookInput(false);
	SetInputMode(FInputModeGameOnly());
	bShowMouseCursor = false;
	bMenuVisible = false;
}

void ABloodPlayerController::HandleGameStarted()
{
	HideMainMenu();
}

void ABloodPlayerController::TogglePause()
{
	if (bMenuVisible)
	{
		return;
	}
	if (!PauseMenu)
	{
		PauseMenu = CreateWidget<UBloodPauseMenuWidget>(this, UBloodPauseMenuWidget::StaticClass());
		if (PauseMenu)
		{
			PauseMenu->OnResumeRequested.AddDynamic(this, &ABloodPlayerController::HandleResumeRequested);
			PauseMenu->OnQuitToMenuRequested.AddDynamic(this, &ABloodPlayerController::HandleQuitToMenuRequested);
			PauseMenu->AddToViewport(9);
			PauseMenu->SetVisibility(ESlateVisibility::Collapsed);
		}
	}
	if (!PauseMenu)
	{
		return;
	}
	bPaused = !bPaused;
	UGameplayStatics::SetGamePaused(this, bPaused);
	if (bPaused)
	{
		PauseMenu->RefreshState();
		PauseMenu->SetVisibility(ESlateVisibility::SelfHitTestInvisible);
		FInputModeUIOnly InputMode;
		InputMode.SetWidgetToFocus(PauseMenu->TakeWidget());
		SetInputMode(InputMode);
		bShowMouseCursor = true;
	}
	else
	{
		PauseMenu->SetVisibility(ESlateVisibility::Collapsed);
		SetInputMode(FInputModeGameOnly());
		bShowMouseCursor = false;
	}
	UE_LOG(LogBloodWorld, Log, TEXT("Pause %s"), bPaused ? TEXT("ON") : TEXT("OFF"));
}

void ABloodPlayerController::HandleResumeRequested()
{
	if (bPaused)
	{
		TogglePause();
	}
}

void ABloodPlayerController::HandleQuitToMenuRequested()
{
	if (bPaused)
	{
		TogglePause();
	}
	ShowMainMenu();
}
