// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "UI/BloodMenus.h"
#include "BloodWorld.h"
#include "SaveSystem/BloodSaveSubsystem.h"
#include "Blueprint/UserWidget.h"
#include "Blueprint/WidgetTree.h"
#include "Components/Border.h"
#include "Components/Button.h"
#include "Components/CanvasPanel.h"
#include "Components/CanvasPanelSlot.h"
#include "Components/CheckBox.h"
#include "Components/Slider.h"
#include "Components/TextBlock.h"
#include "Engine/World.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Styling/CoreStyle.h"

namespace
{
	FSlateFontInfo BloodFont(int32 Size)
	{
		return FCoreStyle::GetDefaultFontStyle(TEXT("Regular"), Size);
	}

	UTextBlock* AddText(UWidgetTree* Tree, UPanelWidget* Parent, const FString& Name, const FString& Text, int32 FontSize, const FLinearColor& Color, FVector2D Position, FVector2D Size)
	{
		UTextBlock* Block = Tree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass(), FName(*Name));
		Block->SetText(FText::FromString(Text));
		Block->SetColorAndOpacity(FSlateColor(Color));
		Block->SetFont(BloodFont(FontSize));
		if (UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(Parent->AddChildToCanvas(Block)))
		{
			Slot->SetPosition(Position);
			Slot->SetSize(Size);
		}
		return Block;
	}

	UButton* AddButton(UWidgetTree* Tree, UPanelWidget* Parent, const FString& Name, const FString& Label, FVector2D Position, FVector2D Size, int32 FontSize = 20)
	{
		UButton* Button = Tree->ConstructWidget<UButton>(UButton::StaticClass(), FName(*Name));
		Button->SetPadding(FMargin(14.0f, 8.0f));
		UTextBlock* LabelBlock = Tree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass(), FName(*Name + TEXT("Label")));
		LabelBlock->SetText(FText::FromString(Label));
		LabelBlock->SetColorAndOpacity(FSlateColor(FLinearColor::White));
		LabelBlock->SetFont(BloodFont(FontSize));
		Button->AddChild(LabelBlock);
		if (UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(Parent->AddChildToCanvas(Button)))
		{
			Slot->SetPosition(Position);
			Slot->SetSize(Size);
		}
		return Button;
	}

	USlider* AddSlider(UWidgetTree* Tree, UPanelWidget* Parent, const FString& Name, FVector2D Position, FVector2D Size, float Value)
	{
		USlider* Slider = Tree->ConstructWidget<USlider>(USlider::StaticClass(), FName(*Name));
		Slider->SetMinValue(0.0f);
		Slider->SetMaxValue(1.0f);
		Slider->SetValue(FMath::Clamp(Value, 0.0f, 1.0f));
		if (UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(Parent->AddChildToCanvas(Slider)))
		{
			Slot->SetPosition(Position);
			Slot->SetSize(Size);
		}
		return Slider;
	}

	void SetButtonLabel(UButton* Button, const FString& Label)
	{
		if (Button)
		{
			if (UTextBlock* TextBlock = Cast<UTextBlock>(Button->GetChildAt(0)))
			{
				TextBlock->SetText(FText::FromString(Label));
			}
		}
	}

	void SetStatus(UTextBlock* Status, const FString& Text)
	{
		if (Status)
		{
			Status->SetText(FText::FromString(Text));
		}
	}
}

UBloodSaveSubsystem* GetSaveSubsystem(const UUserWidget* Widget)
{
	const UWorld* World = Widget ? Widget->GetWorld() : nullptr;
	if (World && World->GetGameInstance())
	{
		return World->GetGameInstance()->GetSubsystem<UBloodSaveSubsystem>();
	}
	return nullptr;
}

// ------------------------------------------------------------------ Main menu

void UBloodMainMenuWidget::NativeConstruct()
{
	Super::NativeConstruct();
	RootCanvas = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("RootCanvas"));
	WidgetTree->RootWidget = RootCanvas;

	UBorder* Shade = WidgetTree->ConstructWidget<UBorder>(UBorder::StaticClass(), TEXT("Shade"));
	Shade->SetBrushColor(FLinearColor(0.0f, 0.0f, 0.0f, 0.45f));
	if (UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(RootCanvas->AddChildToCanvas(Shade)))
	{
		Slot->SetAnchors(FAnchors(0.0f, 0.0f, 1.0f, 1.0f));
		Slot->SetOffsets(FMargin(0.0f));
	}

	AddText(WidgetTree, RootCanvas, TEXT("Title"), TEXT("BLOODWORLD"), 64, FLinearColor(0.92f, 0.25f, 0.2f), FVector2D(48.0f, 36.0f), FVector2D(640.0f, 84.0f));
	AddText(WidgetTree, RootCanvas, TEXT("Subtitle"), TEXT("An open world of city, village, forest and highway."), 18, FLinearColor(0.85f, 0.88f, 0.92f), FVector2D(52.0f, 122.0f), FVector2D(560.0f, 30.0f));

	UButton* NewBtn = AddButton(WidgetTree, RootCanvas, TEXT("NewGame"), TEXT("New Game"), FVector2D(52.0f, 180.0f), FVector2D(300.0f, 52.0f), 22);
	NewBtn->OnClicked.AddDynamic(this, &UBloodMainMenuWidget::HandleNewGame);
	ContinueButton = AddButton(WidgetTree, RootCanvas, TEXT("Continue"), TEXT("Continue"), FVector2D(52.0f, 244.0f), FVector2D(300.0f, 52.0f), 22);
	ContinueButton->OnClicked.AddDynamic(this, &UBloodMainMenuWidget::HandleContinue);

	AddText(WidgetTree, RootCanvas, TEXT("SlotsHeader"), TEXT("Saved games"), 18, FLinearColor(0.8f, 0.85f, 0.9f), FVector2D(52.0f, 326.0f), FVector2D(300.0f, 26.0f));
	SlotText1 = AddText(WidgetTree, RootCanvas, TEXT("Slot1"), TEXT("Slot 1: Empty"), 16, FLinearColor::White, FVector2D(52.0f, 356.0f), FVector2D(340.0f, 24.0f));
	LoadButton1 = AddButton(WidgetTree, RootCanvas, TEXT("Load1"), TEXT("Load slot 1"), FVector2D(52.0f, 382.0f), FVector2D(220.0f, 40.0f), 17);
	LoadButton1->OnClicked.AddDynamic(this, &UBloodMainMenuWidget::HandleLoadSlot1);
	SlotText2 = AddText(WidgetTree, RootCanvas, TEXT("Slot2"), TEXT("Slot 2: Empty"), 16, FLinearColor::White, FVector2D(52.0f, 430.0f), FVector2D(340.0f, 24.0f));
	LoadButton2 = AddButton(WidgetTree, RootCanvas, TEXT("Load2"), TEXT("Load slot 2"), FVector2D(52.0f, 456.0f), FVector2D(220.0f, 40.0f), 17);
	LoadButton2->OnClicked.AddDynamic(this, &UBloodMainMenuWidget::HandleLoadSlot2);
	SlotText3 = AddText(WidgetTree, RootCanvas, TEXT("Slot3"), TEXT("Slot 3: Empty"), 16, FLinearColor::White, FVector2D(52.0f, 504.0f), FVector2D(340.0f, 24.0f));
	LoadButton3 = AddButton(WidgetTree, RootCanvas, TEXT("Load3"), TEXT("Load slot 3"), FVector2D(52.0f, 530.0f), FVector2D(220.0f, 40.0f), 17);
	LoadButton3->OnClicked.AddDynamic(this, &UBloodMainMenuWidget::HandleLoadSlot3);

	UButton* SettingsBtn = AddButton(WidgetTree, RootCanvas, TEXT("Settings"), TEXT("Settings"), FVector2D(52.0f, 596.0f), FVector2D(300.0f, 52.0f), 22);
	SettingsBtn->OnClicked.AddDynamic(this, &UBloodMainMenuWidget::HandleToggleSettings);
	UButton* QuitBtn = AddButton(WidgetTree, RootCanvas, TEXT("Quit"), TEXT("Quit"), FVector2D(52.0f, 660.0f), FVector2D(300.0f, 52.0f), 22);
	QuitBtn->OnClicked.AddDynamic(this, &UBloodMainMenuWidget::HandleQuit);

	StatusText = AddText(WidgetTree, RootCanvas, TEXT("Status"), TEXT(""), 17, FLinearColor(1.0f, 0.75f, 0.35f), FVector2D(52.0f, 716.0f), FVector2D(640.0f, 30.0f));

	// Settings panel (right side overlay).
	UBorder* PanelBorder = WidgetTree->ConstructWidget<UBorder>(UBorder::StaticClass(), TEXT("SettingsBorder"));
	PanelBorder->SetBrushColor(FLinearColor(0.02f, 0.03f, 0.05f, 0.92f));
	if (UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(RootCanvas->AddChildToCanvas(PanelBorder)))
	{
		Slot->SetAnchors(FAnchors(1.0f, 0.0f, 1.0f, 0.0f));
		Slot->SetAlignment(FVector2D(1.0f, 0.0f));
		Slot->SetPosition(FVector2D(-400.0f, 96.0f));
		Slot->SetSize(FVector2D(396.0f, 560.0f));
	}
	SettingsPanel = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("SettingsPanel"));
	PanelBorder->SetContent(SettingsPanel);
	SettingsPanel->SetVisibility(ESlateVisibility::Collapsed);

	AddText(WidgetTree, SettingsPanel, TEXT("SettingsTitle"), TEXT("Settings"), 26, FLinearColor::White, FVector2D(20.0f, 14.0f), FVector2D(340.0f, 36.0f));
	QualityButton = AddButton(WidgetTree, SettingsPanel, TEXT("Quality"), TEXT("Quality: Medium"), FVector2D(20.0f, 64.0f), FVector2D(350.0f, 46.0f), 18);
	QualityButton->OnClicked.AddDynamic(this, &UBloodMainMenuWidget::HandleQualityCycle);
	AddText(WidgetTree, SettingsPanel, TEXT("MasterLabel"), TEXT("Master volume"), 17, FLinearColor(0.9f, 0.92f, 0.95f), FVector2D(20.0f, 132.0f), FVector2D(340.0f, 24.0f));
	MasterSlider = AddSlider(WidgetTree, SettingsPanel, TEXT("MasterSlider"), FVector2D(20.0f, 160.0f), FVector2D(350.0f, 32.0f), MasterVolume);
	MasterSlider->OnValueChanged.AddDynamic(this, &UBloodMainMenuWidget::HandleMasterChanged);
	AddText(WidgetTree, SettingsPanel, TEXT("MusicLabel"), TEXT("Music volume"), 17, FLinearColor(0.9f, 0.92f, 0.95f), FVector2D(20.0f, 206.0f), FVector2D(340.0f, 24.0f));
	MusicSlider = AddSlider(WidgetTree, SettingsPanel, TEXT("MusicSlider"), FVector2D(20.0f, 234.0f), FVector2D(350.0f, 32.0f), MusicVolume);
	MusicSlider->OnValueChanged.AddDynamic(this, &UBloodMainMenuWidget::HandleMusicChanged);
	AddText(WidgetTree, SettingsPanel, TEXT("AmbientLabel"), TEXT("Ambient / weather volume"), 17, FLinearColor(0.9f, 0.92f, 0.95f), FVector2D(20.0f, 280.0f), FVector2D(340.0f, 24.0f));
	AmbientSlider = AddSlider(WidgetTree, SettingsPanel, TEXT("AmbientSlider"), FVector2D(20.0f, 308.0f), FVector2D(350.0f, 32.0f), AmbientVolume);
	AmbientSlider->OnValueChanged.AddDynamic(this, &UBloodMainMenuWidget::HandleAmbientChanged);
	InvertCheckBox = WidgetTree->ConstructWidget<UCheckBox>(UCheckBox::StaticClass(), TEXT("InvertY"));
	InvertCheckBox->SetToolTipText(FText::FromString(TEXT("Invert vertical mouse look")));
	if (UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(SettingsPanel->AddChildToCanvas(InvertCheckBox)))
	{
		Slot->SetPosition(FVector2D(20.0f, 356.0f));
		Slot->SetSize(FVector2D(32.0f, 32.0f));
	}
	InvertCheckBox->OnCheckStateChanged.AddDynamic(this, &UBloodMainMenuWidget::HandleInvertChanged);
	AddText(WidgetTree, SettingsPanel, TEXT("InvertLabel"), TEXT("Invert Y (mouse look)"), 17, FLinearColor(0.9f, 0.92f, 0.95f), FVector2D(62.0f, 360.0f), FVector2D(300.0f, 24.0f));
	UButton* BackBtn = AddButton(WidgetTree, SettingsPanel, TEXT("Back"), TEXT("Back"), FVector2D(20.0f, 480.0f), FVector2D(200.0f, 46.0f), 19);
	BackBtn->OnClicked.AddDynamic(this, &UBloodMainMenuWidget::HandleToggleSettings);

	if (UBloodSaveSubsystem* Saves = GetSaveSubsystem(this))
	{
		MasterVolume = Saves->GetMasterVolume();
		MusicVolume = Saves->GetMusicVolume();
		AmbientVolume = Saves->GetAmbientVolume();
		bInvertY = Saves->GetInvertY();
		QualityPreset = Saves->GetQualityPreset();
		if (MasterSlider) MasterSlider->SetValue(MasterVolume);
		if (MusicSlider) MusicSlider->SetValue(MusicVolume);
		if (AmbientSlider) AmbientSlider->SetValue(AmbientVolume);
		if (InvertCheckBox) InvertCheckBox->SetIsChecked(bInvertY);
	}
	RefreshSlotTexts();
}

void UBloodMainMenuWidget::RefreshSlotTexts()
{
	UBloodSaveSubsystem* Saves = GetSaveSubsystem(this);
	auto SetSlot = [this, Saves](int32 Index, UTextBlock* Text, UButton* Button) {
		if (!Saves)
		{
			if (Text) Text->SetText(FText::FromString(TEXT("Slot unavailable")));
			if (Button) Button->SetIsEnabled(false);
			return;
		}
		const FString Name = UBloodSaveSubsystem::GameplaySlotName(Index);
		if (Text) Text->SetText(FText::FromString(FString::Printf(TEXT("Slot %d: %s"), Index, *Saves->DescribeSlot(Name))));
		if (Button) Button->SetIsEnabled(Saves->SlotExists(Name));
	};
	SetSlot(1, SlotText1, LoadButton1);
	SetSlot(2, SlotText2, LoadButton2);
	SetSlot(3, SlotText3, LoadButton3);
	if (ContinueButton)
	{
		ContinueButton->SetIsEnabled(Saves && Saves->HasAnySave());
	}
	SetButtonLabel(QualityButton, FString::Printf(TEXT("Quality: %s (click to change)"), BloodQualityNames::Name(QualityPreset)));
}

void UBloodMainMenuWidget::HandleNewGame()
{
	if (UBloodSaveSubsystem* Saves = GetSaveSubsystem(this))
	{
		Saves->DeleteSlot(UBloodSaveSubsystem::GameplaySlotName(1));
	}
	OnGameStarted.Broadcast();
	if (UWorld* World = GetWorld())
	{
		const FString MapName = World->GetMapName();
		UGameplayStatics::OpenLevel(this, FName(*MapName));
	}
}

bool UBloodMainMenuWidget::LoadSlotByName(const FString& SlotName)
{
	UBloodSaveSubsystem* Saves = GetSaveSubsystem(this);
	if (!Saves)
	{
		SetStatus(StatusText, TEXT("Save system unavailable."));
		return false;
	}
	FString Reason;
	if (!Saves->LoadFromSlot(SlotName, Reason))
	{
		SetStatus(StatusText, Reason);
		RefreshSlotTexts();
		return false;
	}
	OnGameStarted.Broadcast();
	return true;
}

void UBloodMainMenuWidget::HandleContinue()
{
	UBloodSaveSubsystem* Saves = GetSaveSubsystem(this);
	if (!Saves)
	{
		SetStatus(StatusText, TEXT("Save system unavailable."));
		return;
	}
	for (int32 i = 1; i <= 3; ++i)
	{
		if (Saves->SlotExists(UBloodSaveSubsystem::GameplaySlotName(i)))
		{
			LoadSlotByName(UBloodSaveSubsystem::GameplaySlotName(i));
			return;
		}
	}
	SetStatus(StatusText, TEXT("No saved game found. Start a New Game."));
}

void UBloodMainMenuWidget::HandleLoadSlot1() { LoadSlotByName(UBloodSaveSubsystem::GameplaySlotName(1)); }
void UBloodMainMenuWidget::HandleLoadSlot2() { LoadSlotByName(UBloodSaveSubsystem::GameplaySlotName(2)); }
void UBloodMainMenuWidget::HandleLoadSlot3() { LoadSlotByName(UBloodSaveSubsystem::GameplaySlotName(3)); }

void UBloodMainMenuWidget::HandleToggleSettings()
{
	bSettingsVisible = !bSettingsVisible;
	if (SettingsPanel)
	{
		SettingsPanel->SetVisibility(bSettingsVisible ? ESlateVisibility::Visible : ESlateVisibility::Collapsed);
	}
}

void UBloodMainMenuWidget::HandleQuit()
{
	if (UWorld* World = GetWorld())
	{
		if (APlayerController* PC = World->GetFirstPlayerController())
		{
			UKismetSystemLibrary::QuitGame(this, PC, EQuitGameType::Quit, true);
		}
	}
}

void UBloodMainMenuWidget::HandleQualityCycle()
{
	if (bSyncingSettings)
	{
		return;
	}
	QualityPreset = (QualityPreset + 1) % 5;
	SetButtonLabel(QualityButton, FString::Printf(TEXT("Quality: %s (click to change)"), BloodQualityNames::Name(QualityPreset)));
	if (UBloodSaveSubsystem* Saves = GetSaveSubsystem(this))
	{
		Saves->ApplySettings(QualityPreset, MasterVolume, MusicVolume, AmbientVolume, bInvertY);
	}
	SetStatus(StatusText, FString::Printf(TEXT("Quality preset: %s"), BloodQualityNames::Name(QualityPreset)));
}

void UBloodMainMenuWidget::HandleMasterChanged(float Value)
{
	if (bSyncingSettings) return;
	MasterVolume = Value;
	if (UBloodSaveSubsystem* Saves = GetSaveSubsystem(this)) Saves->ApplySettings(QualityPreset, MasterVolume, MusicVolume, AmbientVolume, bInvertY);
}

void UBloodMainMenuWidget::HandleMusicChanged(float Value)
{
	if (bSyncingSettings) return;
	MusicVolume = Value;
	if (UBloodSaveSubsystem* Saves = GetSaveSubsystem(this)) Saves->ApplySettings(QualityPreset, MasterVolume, MusicVolume, AmbientVolume, bInvertY);
}

void UBloodMainMenuWidget::HandleAmbientChanged(float Value)
{
	if (bSyncingSettings) return;
	AmbientVolume = Value;
	if (UBloodSaveSubsystem* Saves = GetSaveSubsystem(this)) Saves->ApplySettings(QualityPreset, MasterVolume, MusicVolume, AmbientVolume, bInvertY);
}

void UBloodMainMenuWidget::HandleInvertChanged(ECheckBoxState NewState)
{
	if (bSyncingSettings) return;
	bInvertY = NewState == ECheckBoxState::Checked;
	if (UBloodSaveSubsystem* Saves = GetSaveSubsystem(this)) Saves->ApplySettings(QualityPreset, MasterVolume, MusicVolume, AmbientVolume, bInvertY);
}

// ------------------------------------------------------------------ Pause menu

void UBloodPauseMenuWidget::NativeConstruct()
{
	Super::NativeConstruct();
	RootCanvas = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("RootCanvas"));
	WidgetTree->RootWidget = RootCanvas;

	UBorder* Shade = WidgetTree->ConstructWidget<UBorder>(UBorder::StaticClass(), TEXT("Shade"));
	Shade->SetBrushColor(FLinearColor(0.0f, 0.0f, 0.0f, 0.5f));
	if (UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(RootCanvas->AddChildToCanvas(Shade)))
	{
		Slot->SetAnchors(FAnchors(0.0f, 0.0f, 1.0f, 1.0f));
		Slot->SetOffsets(FMargin(0.0f));
	}

	UBorder* PanelBorder = WidgetTree->ConstructWidget<UBorder>(UBorder::StaticClass(), TEXT("Panel"));
	PanelBorder->SetBrushColor(FLinearColor(0.02f, 0.03f, 0.05f, 0.94f));
	if (UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(RootCanvas->AddChildToCanvas(PanelBorder)))
	{
		Slot->SetAnchors(FAnchors(0.5f, 0.5f, 0.5f, 0.5f));
		Slot->SetAlignment(FVector2D(0.5f, 0.5f));
		Slot->SetSize(FVector2D(520.0f, 640.0f));
	}
	UCanvasPanel* Panel = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("PanelCanvas"));
	PanelBorder->SetContent(Panel);

	AddText(WidgetTree, Panel, TEXT("Title"), TEXT("PAUSED"), 40, FLinearColor::White, FVector2D(24.0f, 18.0f), FVector2D(460.0f, 54.0f));
	UButton* ResumeBtn = AddButton(WidgetTree, Panel, TEXT("Resume"), TEXT("Resume"), FVector2D(24.0f, 92.0f), FVector2D(460.0f, 52.0f), 21);
	ResumeBtn->OnClicked.AddDynamic(this, &UBloodPauseMenuWidget::HandleResume);

	SlotLabel = AddText(WidgetTree, Panel, TEXT("SlotLabel"), TEXT("Save slot: 1"), 18, FLinearColor(0.9f, 0.92f, 0.95f), FVector2D(24.0f, 162.0f), FVector2D(300.0f, 26.0f));
	UButton* CycleSlotBtn = AddButton(WidgetTree, Panel, TEXT("CycleSlot"), TEXT("Cycle slot"), FVector2D(330.0f, 156.0f), FVector2D(160.0f, 42.0f), 17);
	CycleSlotBtn->OnClicked.AddDynamic(this, &UBloodPauseMenuWidget::HandleCycleSlot);
	UButton* SaveBtn = AddButton(WidgetTree, Panel, TEXT("Save"), TEXT("Save game"), FVector2D(24.0f, 206.0f), FVector2D(460.0f, 52.0f), 21);
	SaveBtn->OnClicked.AddDynamic(this, &UBloodPauseMenuWidget::HandleSave);

	UButton* SettingsBtn = AddButton(WidgetTree, Panel, TEXT("Settings"), TEXT("Settings"), FVector2D(24.0f, 272.0f), FVector2D(460.0f, 52.0f), 21);
	SettingsBtn->OnClicked.AddDynamic(this, &UBloodPauseMenuWidget::HandleToggleSettings);

	SettingsPanel = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("SettingsPanel"));
	if (UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(Panel->AddChildToCanvas(SettingsPanel)))
	{
		Slot->SetPosition(FVector2D(24.0f, 336.0f));
		Slot->SetSize(FVector2D(470.0f, 230.0f));
	}
	SettingsPanel->SetVisibility(ESlateVisibility::Collapsed);
	QualityButton = AddButton(WidgetTree, SettingsPanel, TEXT("Quality"), TEXT("Quality: Medium"), FVector2D(0.0f, 0.0f), FVector2D(470.0f, 42.0f), 17);
	QualityButton->OnClicked.AddDynamic(this, &UBloodPauseMenuWidget::HandleQualityCycle);
	AddText(WidgetTree, SettingsPanel, TEXT("MasterLabel"), TEXT("Master"), 16, FLinearColor(0.9f, 0.92f, 0.95f), FVector2D(0.0f, 52.0f), FVector2D(120.0f, 22.0f));
	MasterSlider = AddSlider(WidgetTree, SettingsPanel, TEXT("MasterSlider"), FVector2D(120.0f, 50.0f), FVector2D(340.0f, 28.0f), MasterVolume);
	MasterSlider->OnValueChanged.AddDynamic(this, &UBloodPauseMenuWidget::HandleMasterChanged);
	AddText(WidgetTree, SettingsPanel, TEXT("MusicLabel"), TEXT("Music"), 16, FLinearColor(0.9f, 0.92f, 0.95f), FVector2D(0.0f, 86.0f), FVector2D(120.0f, 22.0f));
	MusicSlider = AddSlider(WidgetTree, SettingsPanel, TEXT("MusicSlider"), FVector2D(120.0f, 84.0f), FVector2D(340.0f, 28.0f), MusicVolume);
	MusicSlider->OnValueChanged.AddDynamic(this, &UBloodPauseMenuWidget::HandleMusicChanged);
	AddText(WidgetTree, SettingsPanel, TEXT("AmbientLabel"), TEXT("Ambient"), 16, FLinearColor(0.9f, 0.92f, 0.95f), FVector2D(0.0f, 120.0f), FVector2D(120.0f, 22.0f));
	AmbientSlider = AddSlider(WidgetTree, SettingsPanel, TEXT("AmbientSlider"), FVector2D(120.0f, 118.0f), FVector2D(340.0f, 28.0f), AmbientVolume);
	AmbientSlider->OnValueChanged.AddDynamic(this, &UBloodPauseMenuWidget::HandleAmbientChanged);
	InvertCheckBox = WidgetTree->ConstructWidget<UCheckBox>(UCheckBox::StaticClass(), TEXT("InvertY"));
	if (UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(SettingsPanel->AddChildToCanvas(InvertCheckBox)))
	{
		Slot->SetPosition(FVector2D(0.0f, 156.0f));
		Slot->SetSize(FVector2D(30.0f, 30.0f));
	}
	InvertCheckBox->OnCheckStateChanged.AddDynamic(this, &UBloodPauseMenuWidget::HandleInvertChanged);
	AddText(WidgetTree, SettingsPanel, TEXT("InvertLabel"), TEXT("Invert Y"), 16, FLinearColor(0.9f, 0.92f, 0.95f), FVector2D(40.0f, 160.0f), FVector2D(160.0f, 22.0f));

	UButton* QuitBtn = AddButton(WidgetTree, Panel, TEXT("QuitToMenu"), TEXT("Quit to main menu"), FVector2D(24.0f, 578.0f), FVector2D(460.0f, 48.0f), 19);
	QuitBtn->OnClicked.AddDynamic(this, &UBloodPauseMenuWidget::HandleQuitToMenu);
	StatusText = AddText(WidgetTree, Panel, TEXT("Status"), TEXT(""), 16, FLinearColor(1.0f, 0.75f, 0.35f), FVector2D(24.0f, 540.0f), FVector2D(460.0f, 26.0f));
}

void UBloodPauseMenuWidget::RefreshState()
{
	if (UBloodSaveSubsystem* Saves = GetSaveSubsystem(this))
	{
		bSyncingSettings = true;
		MasterVolume = Saves->GetMasterVolume();
		MusicVolume = Saves->GetMusicVolume();
		AmbientVolume = Saves->GetAmbientVolume();
		bInvertY = Saves->GetInvertY();
		QualityPreset = Saves->GetQualityPreset();
		if (MasterSlider) MasterSlider->SetValue(MasterVolume);
		if (MusicSlider) MusicSlider->SetValue(MusicVolume);
		if (AmbientSlider) AmbientSlider->SetValue(AmbientVolume);
		if (InvertCheckBox) InvertCheckBox->SetIsChecked(bInvertY);
		bSyncingSettings = false;
	}
	SetButtonLabel(QualityButton, FString::Printf(TEXT("Quality: %s (click to change)"), BloodQualityNames::Name(QualityPreset)));
	if (SlotLabel)
	{
		SlotLabel->SetText(FText::FromString(FString::Printf(TEXT("Save slot: %d"), SelectedSlot)));
	}
}

void UBloodPauseMenuWidget::ApplyCurrentSettings()
{
	if (UBloodSaveSubsystem* Saves = GetSaveSubsystem(this))
	{
		Saves->ApplySettings(QualityPreset, MasterVolume, MusicVolume, AmbientVolume, bInvertY);
	}
}

void UBloodPauseMenuWidget::HandleResume() { OnResumeRequested.Broadcast(); }
void UBloodPauseMenuWidget::HandleQuitToMenu() { OnQuitToMenuRequested.Broadcast(); }

void UBloodPauseMenuWidget::HandleCycleSlot()
{
	SelectedSlot = SelectedSlot % 3 + 1;
	if (SlotLabel)
	{
		SlotLabel->SetText(FText::FromString(FString::Printf(TEXT("Save slot: %d"), SelectedSlot)));
	}
}

void UBloodPauseMenuWidget::HandleSave()
{
	UBloodSaveSubsystem* Saves = GetSaveSubsystem(this);
	if (!Saves)
	{
		SetStatus(StatusText, TEXT("Save system unavailable."));
		return;
	}
	FString Reason;
	if (Saves->SaveToSlot(UBloodSaveSubsystem::GameplaySlotName(SelectedSlot), Reason))
	{
		SetStatus(StatusText, FString::Printf(TEXT("Saved to slot %d."), SelectedSlot));
	}
	else
	{
		SetStatus(StatusText, Reason);
	}
}

void UBloodPauseMenuWidget::HandleToggleSettings()
{
	bSettingsVisible = !bSettingsVisible;
	if (SettingsPanel)
	{
		SettingsPanel->SetVisibility(bSettingsVisible ? ESlateVisibility::Visible : ESlateVisibility::Collapsed);
	}
}

void UBloodPauseMenuWidget::HandleQualityCycle()
{
	if (bSyncingSettings) return;
	QualityPreset = (QualityPreset + 1) % 5;
	SetButtonLabel(QualityButton, FString::Printf(TEXT("Quality: %s (click to change)"), BloodQualityNames::Name(QualityPreset)));
	ApplyCurrentSettings();
}

void UBloodPauseMenuWidget::HandleMasterChanged(float Value)
{
	if (bSyncingSettings) return;
	MasterVolume = Value;
	ApplyCurrentSettings();
}

void UBloodPauseMenuWidget::HandleMusicChanged(float Value)
{
	if (bSyncingSettings) return;
	MusicVolume = Value;
	ApplyCurrentSettings();
}

void UBloodPauseMenuWidget::HandleAmbientChanged(float Value)
{
	if (bSyncingSettings) return;
	AmbientVolume = Value;
	ApplyCurrentSettings();
}

void UBloodPauseMenuWidget::HandleInvertChanged(ECheckBoxState NewState)
{
	if (bSyncingSettings) return;
	bInvertY = NewState == ECheckBoxState::Checked;
	ApplyCurrentSettings();
}
