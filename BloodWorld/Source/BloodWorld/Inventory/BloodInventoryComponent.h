// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.
// Inventory module: money + named item stacks owned by the player character.
// Persisted through UBloodSaveSubsystem (values are copied into the save game).

#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "BloodInventoryComponent.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnBloodMoneyChanged, int32, NewMoney);
DECLARE_DYNAMIC_MULTICAST_DELEGATE(FOnBloodInventoryChanged);

UCLASS(ClassGroup = Blood, meta = (BlueprintSpawnableComponent))
class BLOODWORLD_API UBloodInventoryComponent : public UActorComponent
{
	GENERATED_BODY()

public:
	UBloodInventoryComponent();

	UPROPERTY(BlueprintAssignable, Category = "Blood|Inventory")
	FOnBloodMoneyChanged OnMoneyChanged;

	UPROPERTY(BlueprintAssignable, Category = "Blood|Inventory")
	FOnBloodInventoryChanged OnInventoryChanged;

	UFUNCTION(BlueprintPure, Category = "Blood|Inventory")
	int32 GetMoney() const { return Money; }

	UFUNCTION(BlueprintCallable, Category = "Blood|Inventory")
	void AddMoney(int32 Amount);

	/** Returns false (and does not charge) if the player cannot afford Amount. */
	UFUNCTION(BlueprintCallable, Category = "Blood|Inventory")
	bool SpendMoney(int32 Amount);

	UFUNCTION(BlueprintCallable, Category = "Blood|Inventory")
	void AddItem(FName ItemId, int32 Count = 1);

	UFUNCTION(BlueprintCallable, Category = "Blood|Inventory")
	bool RemoveItem(FName ItemId, int32 Count = 1);

	UFUNCTION(BlueprintPure, Category = "Blood|Inventory")
	int32 GetItemCount(FName ItemId) const;

	UFUNCTION(BlueprintPure, Category = "Blood|Inventory")
	TMap<FName, int32> GetItems() const { return Items; }

	/** Save/load hook: replace the whole wallet + inventory atomically. */
	UFUNCTION(BlueprintCallable, Category = "Blood|Inventory")
	void SetMoneyAndItems(int32 NewMoney, const TMap<FName, int32>& NewItems);

protected:
	UPROPERTY(VisibleAnywhere, Category = "Blood|Inventory")
	int32 Money = 250;

	UPROPERTY(VisibleAnywhere, Category = "Blood|Inventory")
	TMap<FName, int32> Items;
};
