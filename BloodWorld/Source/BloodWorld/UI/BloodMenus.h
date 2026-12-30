// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// UI module: main menu (New/Continue with slots, Settings, Quit) and pause menu
// (Resume, Save with slot selector, Settings, Quit to menu), all code-built UMG
// wired to UBloodSaveSubsystem. No dead buttons: every control performs an action.

#pragma once

#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "BloodMenus.generated.h"

class UCanvasPanel;
class UTextBlock;
class UButton;
class USlider;
class UCheckBox;

DECLARE_DYNAMIC_MULTICAST_DELEGATE(FOnBloodGameStarted);
DECLARE_DYNAMIC_MULTICAST_DELEGATE(FOnBloodResumeRequested);

/** Shared quality preset names (0..4). */
namespace BloodQualityNames
{
	inline const TCHAR* Name(int32 Preset)
	{
		switch (Preset)
		{
		case 0: return TEXT("Low");
		case 1: return TEXT("Medium-Low");
		case 2: return TEXT("Medium");
		case 3: return TEXT("High");
		default: return TEXT("Epic");
		}
	}
}

UCLASS()
class BLOODWORLD_API UBloodMainMenuWidget : public UUserWidget
{
	GENERATED_BODY()

public:
	UPROPERTY(BlueprintAssignable, Category = "Blood|UI|Menu")
	FOnBloodGameStarted OnGameStarted;

	UFUNCTION(BlueprintCallable, Category = "Blood|UI|Menu")
	void RefreshSlotTexts();

protected:
	virtual void NativeConstruct() override;

private:
	UFUNCTION()
	void HandleNewGame();

	UFUNCTION()
	void HandleContinue();

	UFUNCTION()
	void HandleLoadSlot1();

	UFUNCTION()
	void HandleLoadSlot2();

	UFUNCTION()
	void HandleLoadSlot3();

	UFUNCTION()
	void HandleToggleSettings();

	UFUNCTION()
	void HandleQuit();

	UFUNCTION()
	void HandleQualityCycle();

	UFUNCTION()
	void HandleMasterChanged(float Value);

	UFUNCTION()
	void HandleMusicChanged(float Value);

	UFUNCTION()
	void HandleAmbientChanged(float Value);

	UFUNCTION()
	void HandleInvertChanged(ECheckBoxState NewState);

	bool LoadSlotByName(const FString& SlotName);

	UCanvasPanel* RootCanvas = nullptr;
	UCanvasPanel* SettingsPanel = nullptr;
	UTextBlock* StatusText = nullptr;
	UTextBlock* SlotText1 = nullptr;
	UTextBlock* SlotText2 = nullptr;
	UTextBlock* SlotText3 = nullptr;
	UButton* LoadButton1 = nullptr;
	UButton* LoadButton2 = nullptr;
	UButton* LoadButton3 = nullptr;
	UButton* ContinueButton = nullptr;
	UButton* QualityButton = nullptr;
	USlider* MasterSlider = nullptr;
	USlider* MusicSlider = nullptr;
	USlider* AmbientSlider = nullptr;
	UCheckBox* InvertCheckBox = nullptr;
	int32 QualityPreset = 2;
	float MasterVolume = 1.0f;
	float MusicVolume = 1.0f;
	float AmbientVolume = 1.0f;
	bool bInvertY = false;
	bool bSyncingSettings = false;
	bool bSettingsVisible = false;
};

UCLASS()
class BLOODWORLD_API UBloodPauseMenuWidget : public UUserWidget
{
	GENERATED_BODY()

public:
	UPROPERTY(BlueprintAssignable, Category = "Blood|UI|Menu")
	FOnBloodResumeRequested OnResumeRequested;

	UPROPERTY(BlueprintAssignable, Category = "Blood|UI|Menu")
	FOnBloodGameStarted OnQuitToMenuRequested;

	UFUNCTION(BlueprintCallable, Category = "Blood|UI|Menu")
	void RefreshState();

protected:
	virtual void NativeConstruct() override;

private:
	UFUNCTION()
	void HandleResume();

	UFUNCTION()
	void HandleSave();

	UFUNCTION()
	void HandleCycleSlot();

	UFUNCTION()
	void HandleToggleSettings();

	UFUNCTION()
	void HandleQuitToMenu();

	UFUNCTION()
	void HandleQualityCycle();

	UFUNCTION()
	void HandleMasterChanged(float Value);

	UFUNCTION()
	void HandleMusicChanged(float Value);

	UFUNCTION()
	void HandleAmbientChanged(float Value);

	UFUNCTION()
	void HandleInvertChanged(ECheckBoxState NewState);

	void ApplyCurrentSettings();

	UCanvasPanel* RootCanvas = nullptr;
	UCanvasPanel* SettingsPanel = nullptr;
	UTextBlock* StatusText = nullptr;
	UTextBlock* SlotLabel = nullptr;
	UButton* QualityButton = nullptr;
	USlider* MasterSlider = nullptr;
	USlider* MusicSlider = nullptr;
	USlider* AmbientSlider = nullptr;
	UCheckBox* InvertCheckBox = nullptr;
	int32 SelectedSlot = 1;
	int32 QualityPreset = 2;
	float MasterVolume = 1.0f;
	float MusicVolume = 1.0f;
	float AmbientVolume = 1.0f;
	bool bInvertY = false;
	bool bSyncingSettings = false;
	bool bSettingsVisible = false;
};
