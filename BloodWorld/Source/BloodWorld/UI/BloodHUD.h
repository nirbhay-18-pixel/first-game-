// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// UI module: in-game HUD built entirely in C++ (health/stamina, money, mission tracker,
// clock/weather, interaction prompt, NPC dialogue panel, minimap). No editor-authored
// widget assets required, so the bare project boots straight into the game.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/HUD.h"
#include "BloodIntegration/BloodWorldData.h"
#include "UI/BloodHUD.generated.h"

class ABloodPlayerCharacter;
class ABloodMissionManager;
class ABloodEnvironmentController;
class ABloodNPCCharacter;
class ABloodWorldLoader;
class UProgressBar;
class UTextBlock;
class UBorder;
class UCanvasPanel;

/** Top-down minimap drawn from BloodCore world data (zones, roads, river, buildings, objective). */
UCLASS()
class BLOODWORLD_API UBloodMinimapWidget : public UUserWidget
{
	GENERATED_BODY()

public:
	UFUNCTION(BlueprintCallable, Category = "Blood|UI|Minimap")
	void SetWorldData(const FBloodWorldData& InData);

	UFUNCTION(BlueprintCallable, Category = "Blood|UI|Minimap")
	void SetObjectiveLocation(const FVector& ObjectiveLocationUE, bool bHasObjective);

	virtual int32 NativeOnPaint(const FPaintArgs& Args, const FGeometry& AllottedGeometry, const FSlateRect& MyCullingRect, FSlateWindowElementList& OutDrawElements, int32 LayerId, const FWidgetStyle& InWidgetStyle, bool bParentEnabled) const override;

protected:
	virtual void NativeConstruct() override;

private:
	void DrawBox(FSlateWindowElementList& OutDrawElements, int32 LayerId, const FPaintArgs& Args, FVector2D Position, FVector2D Size, const FLinearColor& Color) const;
	FVector2D WorldToMap(const FVector2D& MeterXZ, const FGeometry& AllottedGeometry) const;

	FBloodWorldData CachedData;
	bool bHasData = false;
	FVector ObjectiveLocationUE = FVector::ZeroVector;
	bool bHasObjective = false;
	mutable FSlateBrush BoxBrush;
};

/** Main in-game HUD widget (bars, money, mission, prompt, dialogue, minimap). */
UCLASS()
class BLOODWORLD_API UBloodHUDWidget : public UUserWidget
{
	GENERATED_BODY()

public:
	void BindPlayer(ABloodPlayerCharacter* Player);
	void BindMissionManager(ABloodMissionManager* Manager);
	void BindEnvironment(ABloodEnvironmentController* Environment);

	UFUNCTION(BlueprintCallable, Category = "Blood|UI")
	void ShowDialogue(const FText& Speaker, const FText& Line);

	UFUNCTION(BlueprintCallable, Category = "Blood|UI")
	void SetMinimapWorldData(const FBloodWorldData& Data);

	/** Poll-based refresh (clock/money/objective marker). Called by ABloodHUD::Tick. */
	void RefreshValues();

protected:
	virtual void NativeConstruct() override;
	virtual void NativeTick(const FGeometry& MyGeometry, float InDeltaTime) override;

private:
	UFUNCTION()
	void HandleHealthChanged(float NewHealth01);

	UFUNCTION()
	void HandleStaminaChanged(float NewStamina01);

	UFUNCTION()
	void HandleMoneyChanged(int32 NewMoney);

	UFUNCTION()
	void HandlePromptChanged(FText NewPrompt);

	UFUNCTION()
	void HandleMissionUpdated(FText Title, FText Objective, int32 Index, int32 Total);

	UTextBlock* MakeText(const FString& Name, const FString& Text, int32 FontSize, const FLinearColor& Color);
	UProgressBar* MakeBar(const FString& Name, const FLinearColor& Color);
	void AddToRoot(UWidget* Widget, FVector2D AnchorMin, FVector2D AnchorMax, FVector2D Position, FVector2D Size, FVector2D Alignment = FVector2D::ZeroVector);

	UCanvasPanel* RootCanvas = nullptr;
	UProgressBar* HealthBar = nullptr;
	UProgressBar* StaminaBar = nullptr;
	UTextBlock* MoneyText = nullptr;
	UTextBlock* MissionTitleText = nullptr;
	UTextBlock* MissionObjectiveText = nullptr;
	UTextBlock* ClockText = nullptr;
	UTextBlock* PromptText = nullptr;
	UBorder* DialoguePanel = nullptr;
	UTextBlock* DialogueSpeakerText = nullptr;
	UTextBlock* DialogueLineText = nullptr;
	UBloodMinimapWidget* Minimap = nullptr;

	TWeakObjectPtr<ABloodPlayerCharacter> BoundPlayer;
	TWeakObjectPtr<ABloodMissionManager> BoundManager;
	TWeakObjectPtr<ABloodEnvironmentController> BoundEnvironment;
	float DialogueTimer = 0.0f;
	bool bMinimapDataSet = false;
};

/** AHUD owner: creates the HUD widget and (re)binds game systems as they spawn. */
UCLASS()
class BLOODWORLD_API ABloodHUD : public AHUD
{
	GENERATED_BODY()

public:
	ABloodHUD();

	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	UFUNCTION(BlueprintPure, Category = "Blood|UI")
	UBloodHUDWidget* GetMainWidget() const { return MainWidget; }

private:
	UFUNCTION()
	void HandleNPCDialogue(FText Speaker, FText Line);

	void SlowBindScan();

	UPROPERTY()
	UBloodHUDWidget* MainWidget = nullptr;

	UPROPERTY()
	TArray<TObjectPtr<ABloodNPCCharacter>> BoundNPCs;

	float BindTimer = 0.0f;
	bool bBoundPlayer = false;
	bool bBoundManager = false;
	bool bBoundEnvironment = false;
	bool bBoundLoader = false;
};
