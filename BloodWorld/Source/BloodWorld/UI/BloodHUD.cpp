// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "UI/BloodHUD.h"
#include "BloodWorld.h"
#include "Player/BloodPlayerCharacter.h"
#include "Inventory/BloodInventoryComponent.h"
#include "Missions/BloodMissionManager.h"
#include "Environment/BloodEnvironmentController.h"
#include "NPC/BloodNPCCharacter.h"
#include "World/BloodWorldLoader.h"
#include "Blueprint/UserWidget.h"
#include "Blueprint/WidgetTree.h"
#include "Components/Border.h"
#include "Components/CanvasPanel.h"
#include "Components/CanvasPanelSlot.h"
#include "Components/ProgressBar.h"
#include "Components/TextBlock.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "EngineUtils.h"
#include "Styling/CoreStyle.h"
#include "Rendering/DrawElements.h"
#include "Widgets/Layout/SlateRect.h"

// ------------------------------------------------------------------ Minimap

void UBloodMinimapWidget::NativeConstruct()
{
	Super::NativeConstruct();
	BoxBrush.DrawType = ESlateBrushDrawType::Box;
	BoxBrush.TintColor = FSlateColor(FLinearColor::White);
}

void UBloodMinimapWidget::SetWorldData(const FBloodWorldData& InData)
{
	CachedData = InData;
	bHasData = CachedData.IsValid();
	InvalidatePaint();
}

void UBloodMinimapWidget::SetObjectiveLocation(const FVector& ObjectiveLocationUEIn, bool bHasObjectiveIn)
{
	ObjectiveLocationUE = ObjectiveLocationUEIn;
	bHasObjective = bHasObjectiveIn;
}

FVector2D UBloodMinimapWidget::WorldToMap(const FVector2D& MeterXZ, const FGeometry& AllottedGeometry) const
{
	const FVector2D LocalSize = AllottedGeometry.GetLocalSize();
	const float MapSize = FMath::Min(LocalSize.X, LocalSize.Y);
	const float WorldSize = FMath::Max(CachedData.WorldSizeM, 1.0f);
	const float Scale = MapSize / WorldSize;
	const FVector2D Offset((LocalSize.X - MapSize) * 0.5f, (LocalSize.Y - MapSize) * 0.5f);
	// Contract +Z north maps to canvas -Y (up).
	return Offset + FVector2D(MeterXZ.X * Scale, MapSize - MeterXZ.Y * Scale);
}

void UBloodMinimapWidget::DrawBox(FSlateWindowElementList& OutDrawElements, int32 LayerId, const FPaintArgs& Args, FVector2D Position, FVector2D Size, const FLinearColor& Color) const
{
	const FPaintGeometry Geom(Position, FSlateLayoutTransform(FVector2D(1.0f, 1.0f), FVector2D::ZeroVector), Size, 1.0f);
	FSlateDrawElement::MakeBox(OutDrawElements, LayerId, Geom, &BoxBrush, ESlateDrawEffect::None, Color);
}

int32 UBloodMinimapWidget::NativeOnPaint(const FPaintArgs& Args, const FGeometry& AllottedGeometry, const FSlateRect& MyCullingRect, FSlateWindowElementList& OutDrawElements, int32 LayerId, const FWidgetStyle& InWidgetStyle, bool bParentEnabled) const
{
	const int32 Layer = Super::NativeOnPaint(Args, AllottedGeometry, MyCullingRect, OutDrawElements, LayerId, InWidgetStyle, bParentEnabled);
	const FVector2D LocalSize = AllottedGeometry.GetLocalSize();
	DrawBox(OutDrawElements, Layer + 1, Args, FVector2D::ZeroVector, LocalSize, FLinearColor(0.02f, 0.03f, 0.05f, 0.78f));
	if (!bHasData)
	{
		return Layer;
	}
	const FPaintGeometry FullGeom(FVector2D::ZeroVector, FSlateLayoutTransform(FVector2D(1.0f, 1.0f), FVector2D::ZeroVector), LocalSize, 1.0f);
	auto DrawPolyline = [this, &OutDrawElements, Layer, &FullGeom, &AllottedGeometry](const TArray<FVector2D>& PointsM, const FLinearColor& Color, float Thickness) {
		if (PointsM.Num() < 2)
		{
			return;
		}
		TArray<FVector2D> CanvasPoints;
		CanvasPoints.Reserve(PointsM.Num());
		for (const FVector2D& P : PointsM)
		{
			CanvasPoints.Add(WorldToMap(P, AllottedGeometry));
		}
		FSlateDrawElement::MakeLines(OutDrawElements, Layer + 2, FullGeom, CanvasPoints, ESlateDrawEffect::None, Color, true, Thickness);
	};

	// Zones (translucent discs approximated by centered squares).
	for (const FBloodZoneData& Zone : CachedData.Zones)
	{
		FLinearColor Color(0.3f, 0.5f, 0.3f, 0.18f);
		if (Zone.Kind == TEXT("city")) Color = FLinearColor(0.9f, 0.75f, 0.3f, 0.22f);
		else if (Zone.Kind == TEXT("village")) Color = FLinearColor(0.45f, 0.85f, 0.4f, 0.22f);
		else if (Zone.Kind == TEXT("forest")) Color = FLinearColor(0.2f, 0.6f, 0.25f, 0.22f);
		else if (Zone.Kind == TEXT("highway")) Color = FLinearColor(0.8f, 0.8f, 0.85f, 0.18f);
		const FVector2D Center = WorldToMap(Zone.CenterM, AllottedGeometry);
		const float MapSize = FMath::Min(LocalSize.X, LocalSize.Y);
		const float RadiusPx = Zone.RadiusM / FMath::Max(CachedData.WorldSizeM, 1.0f) * MapSize;
		DrawBox(OutDrawElements, Layer + 2, Args, Center - FVector2D(RadiusPx, RadiusPx) * 0.5f, FVector2D(RadiusPx, RadiusPx), Color);
	}

	// River + roads.
	DrawPolyline(CachedData.RiverPointsM, FLinearColor(0.25f, 0.55f, 0.95f, 0.9f), 2.5f);
	for (const FBloodRoadData& Road : CachedData.Roads)
	{
		DrawPolyline(Road.PointsM, FLinearColor(0.85f, 0.8f, 0.65f, 0.85f), Road.Kind == TEXT("highway") ? 3.0f : 1.8f);
	}

	// Buildings (tiny dots).
	for (const FBloodBuildingData& B : CachedData.Buildings)
	{
		const FVector2D P = WorldToMap(B.PosM, AllottedGeometry);
		DrawBox(OutDrawElements, Layer + 3, Args, P - FVector2D(1.5f, 1.5f), FVector2D(3.0f, 3.0f), FLinearColor(0.9f, 0.85f, 0.75f, 0.9f));
	}

	// Objective marker (pulsing).
	if (bHasObjective)
	{
		const FVector2D P = WorldToMap(FVector2D(ObjectiveLocationUE.X / 100.0f, ObjectiveLocationUE.Y / 100.0f), AllottedGeometry);
		const float Pulse = 5.0f + FMath::Sin((float)FPlatformTime::Seconds() * 4.0f) * 1.8f;
		DrawBox(OutDrawElements, Layer + 4, Args, P - FVector2D(Pulse, Pulse), FVector2D(Pulse * 2.0f, Pulse * 2.0f), FLinearColor(1.0f, 0.75f, 0.2f, 0.95f));
	}

	// Player arrow (north up; UE yaw 0 = east, 90 = north).
	if (const UWorld* World = GetWorld())
	{
		if (const APlayerController* PC = World->GetFirstPlayerController())
		{
			if (const APawn* Pawn = PC->GetPawn())
			{
				const FVector2D PlayerM(Pawn->GetActorLocation().X / 100.0f, Pawn->GetActorLocation().Y / 100.0f);
				const FVector2D Pos = WorldToMap(PlayerM, AllottedGeometry);
				const float YawRad = FMath::DegreesToRadians(Pawn->GetActorRotation().Yaw);
				const FVector2D Dir(FMath::Cos(YawRad), -FMath::Sin(YawRad));
				const FVector2D Perp(-Dir.Y, Dir.X);
				const TArray<FVector2D> Arrow = { Pos + Dir * 9.0f, Pos - Dir * 6.0f + Perp * 5.0f, Pos - Dir * 6.0f - Perp * 5.0f, Pos + Dir * 9.0f };
				FSlateDrawElement::MakeLines(OutDrawElements, Layer + 5, FullGeom, Arrow, ESlateDrawEffect::None, FLinearColor::White, true, 2.0f);
			}
		}
	}
	return Layer;
}

// ------------------------------------------------------------------ HUD widget

void UBloodHUDWidget::AddToRoot(UWidget* Widget, FVector2D AnchorMin, FVector2D AnchorMax, FVector2D Position, FVector2D Size, FVector2D Alignment)
{
	UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(RootCanvas->AddChildToCanvas(Widget));
	if (Slot)
	{
		Slot->SetAnchors(FAnchors(AnchorMin, AnchorMax));
		Slot->SetPosition(Position);
		Slot->SetSize(Size);
		Slot->SetAlignment(Alignment);
	}
}

UTextBlock* UBloodHUDWidget::MakeText(const FString& Name, const FString& Text, int32 FontSize, const FLinearColor& Color)
{
	UTextBlock* Block = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass(), FName(*Name));
	Block->SetText(FText::FromString(Text));
	Block->SetColorAndOpacity(FSlateColor(Color));
#if !UE_BUILD_SHIPPING
	Block->SetFont(FCoreStyle::GetDefaultFontStyle(TEXT("Regular"), FontSize));
#else
	Block->SetFont(FCoreStyle::GetDefaultFontStyle(TEXT("Regular"), FontSize));
#endif
	return Block;
}

UProgressBar* UBloodHUDWidget::MakeBar(const FString& Name, const FLinearColor& Color)
{
	UProgressBar* Bar = WidgetTree->ConstructWidget<UProgressBar>(UProgressBar::StaticClass(), FName(*Name));
	Bar->SetFillColorAndOpacity(Color);
	Bar->SetPercent(1.0f);
	return Bar;
}

void UBloodHUDWidget::NativeConstruct()
{
	Super::NativeConstruct();
	RootCanvas = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("RootCanvas"));
	WidgetTree->RootWidget = RootCanvas;

	HealthBar = MakeBar(TEXT("HealthBar"), FLinearColor(0.75f, 0.18f, 0.16f));
	AddToRoot(HealthBar, FVector2D(0.0f, 0.0f), FVector2D(0.0f, 0.0f), FVector2D(24.0f, 24.0f), FVector2D(280.0f, 20.0f));
	StaminaBar = MakeBar(TEXT("StaminaBar"), FLinearColor(0.85f, 0.68f, 0.2f));
	AddToRoot(StaminaBar, FVector2D(0.0f, 0.0f), FVector2D(0.0f, 0.0f), FVector2D(24.0f, 50.0f), FVector2D(280.0f, 13.0f));

	MissionTitleText = MakeText(TEXT("MissionTitle"), TEXT(""), 20, FLinearColor::White);
	AddToRoot(MissionTitleText, FVector2D(0.0f, 0.0f), FVector2D(0.0f, 0.0f), FVector2D(24.0f, 74.0f), FVector2D(440.0f, 28.0f));
	MissionObjectiveText = MakeText(TEXT("MissionObjective"), TEXT(""), 16, FLinearColor(0.85f, 0.9f, 1.0f));
	AddToRoot(MissionObjectiveText, FVector2D(0.0f, 0.0f), FVector2D(0.0f, 0.0f), FVector2D(24.0f, 102.0f), FVector2D(440.0f, 24.0f));

	ClockText = MakeText(TEXT("Clock"), TEXT(""), 16, FLinearColor(0.9f, 0.92f, 0.95f));
	AddToRoot(ClockText, FVector2D(0.0f, 0.0f), FVector2D(0.0f, 0.0f), FVector2D(24.0f, 130.0f), FVector2D(440.0f, 24.0f));

	MoneyText = MakeText(TEXT("Money"), TEXT("$250"), 24, FLinearColor(1.0f, 0.85f, 0.3f));
	AddToRoot(MoneyText, FVector2D(1.0f, 0.0f), FVector2D(1.0f, 0.0f), FVector2D(-24.0f, 84.0f), FVector2D(180.0f, 32.0f), FVector2D(1.0f, 0.0f));

	Minimap = WidgetTree->ConstructWidget<UBloodMinimapWidget>(UBloodMinimapWidget::StaticClass(), TEXT("Minimap"));
	AddToRoot(Minimap, FVector2D(1.0f, 0.0f), FVector2D(1.0f, 0.0f), FVector2D(-24.0f, 24.0f), FVector2D(220.0f, 220.0f), FVector2D(1.0f, 0.0f));

	DialoguePanel = WidgetTree->ConstructWidget<UBorder>(UBorder::StaticClass(), TEXT("DialoguePanel"));
	DialoguePanel->SetBrushColor(FLinearColor(0.0f, 0.0f, 0.0f, 0.62f));
	DialoguePanel->SetVisibility(ESlateVisibility::Collapsed);
	AddToRoot(DialoguePanel, FVector2D(0.5f, 1.0f), FVector2D(0.5f, 1.0f), FVector2D(0.0f, -150.0f), FVector2D(560.0f, 110.0f), FVector2D(0.5f, 1.0f));
	UCanvasPanel* DialogueCanvas = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("DialogueCanvas"));
	DialoguePanel->SetContent(DialogueCanvas);
	DialogueSpeakerText = MakeText(TEXT("DialogueSpeaker"), TEXT(""), 18, FLinearColor(1.0f, 0.85f, 0.4f));
	{
		UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(DialogueCanvas->AddChildToCanvas(DialogueSpeakerText));
		if (Slot) { Slot->SetPosition(FVector2D(14.0f, 8.0f)); Slot->SetSize(FVector2D(530.0f, 24.0f)); }
	}
	DialogueLineText = MakeText(TEXT("DialogueLine"), TEXT(""), 17, FLinearColor::White);
	{
		UCanvasPanelSlot* Slot = Cast<UCanvasPanelSlot>(DialogueCanvas->AddChildToCanvas(DialogueLineText));
		if (Slot) { Slot->SetPosition(FVector2D(14.0f, 36.0f)); Slot->SetSize(FVector2D(530.0f, 64.0f)); }
		DialogueLineText->SetAutoWrapText(true);
	}

	PromptText = MakeText(TEXT("Prompt"), TEXT(""), 20, FLinearColor::White);
	AddToRoot(PromptText, FVector2D(0.5f, 1.0f), FVector2D(0.5f, 1.0f), FVector2D(0.0f, -190.0f), FVector2D(420.0f, 30.0f), FVector2D(0.5f, 1.0f));
}

void UBloodHUDWidget::BindPlayer(ABloodPlayerCharacter* Player)
{
	if (!Player || BoundPlayer.Get() == Player)
	{
		return;
	}
	BoundPlayer = Player;
	Player->OnHealthChanged.AddDynamic(this, &UBloodHUDWidget::HandleHealthChanged);
	Player->OnStaminaChanged.AddDynamic(this, &UBloodHUDWidget::HandleStaminaChanged);
	Player->OnInteractPromptChanged.AddDynamic(this, &UBloodHUDWidget::HandlePromptChanged);
	if (UBloodInventoryComponent* Inventory = Player->GetBloodInventory())
	{
		Inventory->OnMoneyChanged.AddDynamic(this, &UBloodHUDWidget::HandleMoneyChanged);
		HandleMoneyChanged(Inventory->GetMoney());
	}
	HandleHealthChanged(Player->GetHealth01());
	HandleStaminaChanged(Player->GetStamina01());
}

void UBloodHUDWidget::BindMissionManager(ABloodMissionManager* Manager)
{
	if (!Manager || BoundManager.Get() == Manager)
	{
		return;
	}
	BoundManager = Manager;
	Manager->OnMissionUpdated.AddDynamic(this, &UBloodHUDWidget::HandleMissionUpdated);
	HandleMissionUpdated(FText::GetEmpty(), Manager->GetCurrentObjectiveText(), Manager->GetCurrentMissionIndex(), 0);
}

void UBloodHUDWidget::BindEnvironment(ABloodEnvironmentController* Environment)
{
	BoundEnvironment = Environment;
}

void UBloodHUDWidget::SetMinimapWorldData(const FBloodWorldData& Data)
{
	if (Minimap)
	{
		Minimap->SetWorldData(Data);
	}
	bMinimapDataSet = true;
}

void UBloodHUDWidget::ShowDialogue(const FText& Speaker, const FText& Line)
{
	if (DialoguePanel)
	{
		DialoguePanel->SetVisibility(ESlateVisibility::Visible);
	}
	if (DialogueSpeakerText) DialogueSpeakerText->SetText(Speaker);
	if (DialogueLineText) DialogueLineText->SetText(Line);
	DialogueTimer = 6.0f;
}

void UBloodHUDWidget::HandleHealthChanged(float NewHealth01)
{
	if (HealthBar) HealthBar->SetPercent(NewHealth01);
}

void UBloodHUDWidget::HandleStaminaChanged(float NewStamina01)
{
	if (StaminaBar) StaminaBar->SetPercent(NewStamina01);
}

void UBloodHUDWidget::HandleMoneyChanged(int32 NewMoney)
{
	if (MoneyText) MoneyText->SetText(FText::FromString(FString::Printf(TEXT("$%d"), NewMoney)));
}

void UBloodHUDWidget::HandlePromptChanged(FText NewPrompt)
{
	if (PromptText) PromptText->SetText(NewPrompt);
}

void UBloodHUDWidget::HandleMissionUpdated(FText Title, FText Objective, int32 Index, int32 Total)
{
	if (MissionObjectiveText) MissionObjectiveText->SetText(Objective);
	if (MissionTitleText)
	{
		if (Total > 0)
		{
			MissionTitleText->SetText(FText::FromString(FString::Printf(TEXT("%s  (%d/%d)"), *Title.ToString(), FMath::Min(Index + 1, Total), Total)));
		}
		else
		{
			MissionTitleText->SetText(Title);
		}
	}
}

void UBloodHUDWidget::RefreshValues()
{
	if (!bMinimapDataSet && Minimap && BoundPlayer.IsValid())
	{
		// Minimap data arrives via AHUD slow-scan (SetMinimapWorldData).
	}
	if (Minimap && BoundManager.IsValid())
	{
		Minimap->SetObjectiveLocation(BoundManager->GetCurrentObjectiveLocation(), BoundManager->HasActiveMission());
	}
	if (ClockText && BoundEnvironment.IsValid())
	{
		const float Hour = BoundEnvironment->GetWorldHour();
		const int32 H = (int32)Hour;
		const int32 M = (int32)((Hour - H) * 60.0f);
		FString WeatherName = TEXT("Clear");
		switch (BoundEnvironment->GetWeather())
		{
		case EBloodWeather::Cloudy: WeatherName = TEXT("Cloudy"); break;
		case EBloodWeather::Rain: WeatherName = TEXT("Rain"); break;
		case EBloodWeather::Storm: WeatherName = TEXT("Storm"); break;
		default: break;
		}
		const FString ClockStr = FString::Printf(TEXT("%02d:%02d  %s"), H, M, *WeatherName);
		if (ClockText->GetText().ToString() != ClockStr)
		{
			ClockText->SetText(FText::FromString(ClockStr));
		}
	}
}

void UBloodHUDWidget::NativeTick(const FGeometry& MyGeometry, float InDeltaTime)
{
	Super::NativeTick(MyGeometry, InDeltaTime);
	if (DialogueTimer > 0.0f)
	{
		DialogueTimer -= InDeltaTime;
		if (DialogueTimer <= 0.0f && DialoguePanel)
		{
			DialoguePanel->SetVisibility(ESlateVisibility::Collapsed);
		}
	}
}

// ------------------------------------------------------------------ AHUD

ABloodHUD::ABloodHUD()
{
	PrimaryActorTick.bCanEverTick = true;
}

void ABloodHUD::BeginPlay()
{
	Super::BeginPlay();
	if (PlayerOwner)
	{
		MainWidget = CreateWidget<UBloodHUDWidget>(PlayerOwner, UBloodHUDWidget::StaticClass());
		if (MainWidget)
		{
			MainWidget->AddToViewport(1);
		}
	}
}

void ABloodHUD::HandleNPCDialogue(FText Speaker, FText Line)
{
	if (MainWidget)
	{
		MainWidget->ShowDialogue(Speaker, Line);
	}
}

void ABloodHUD::SlowBindScan()
{
	UWorld* World = GetWorld();
	if (!World || !MainWidget)
	{
		return;
	}
	if (!bBoundPlayer)
	{
		if (ABloodPlayerCharacter* Player = Cast<ABloodPlayerCharacter>(UGameplayStatics::GetPlayerCharacter(World, 0)))
		{
			MainWidget->BindPlayer(Player);
			bBoundPlayer = true;
		}
	}
	if (!bBoundManager)
	{
		for (TActorIterator<ABloodMissionManager> It(World); It; ++It)
		{
			MainWidget->BindMissionManager(*It);
			bBoundManager = true;
			break;
		}
	}
	if (!bBoundEnvironment)
	{
		for (TActorIterator<ABloodEnvironmentController> It(World); It; ++It)
		{
			MainWidget->BindEnvironment(*It);
			bBoundEnvironment = true;
			break;
		}
	}
	if (!bBoundLoader)
	{
		for (TActorIterator<ABloodWorldLoader> It(World); It; ++It)
		{
			if (It->HasWorldData())
			{
				MainWidget->SetMinimapWorldData(It->GetWorldData());
				bBoundLoader = true;
			}
			break;
		}
	}
	// NPC dialogue bindings (cheap scan only until casts stabilize).
	for (TActorIterator<ABloodNPCCharacter> It(World); It; ++It)
	{
		ABloodNPCCharacter* NPC = *It;
		if (NPC && !BoundNPCs.Contains(NPC))
		{
			NPC->OnDialogue.AddDynamic(this, &ABloodHUD::HandleNPCDialogue);
			BoundNPCs.Add(NPC);
		}
	}
}

void ABloodHUD::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	BindTimer -= DeltaSeconds;
	if (BindTimer <= 0.0f)
	{
		BindTimer = 0.6f;
		SlowBindScan();
	}
	if (MainWidget)
	{
		MainWidget->RefreshValues();
	}
}
