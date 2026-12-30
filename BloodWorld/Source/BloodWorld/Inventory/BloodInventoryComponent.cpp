// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "Inventory/BloodInventoryComponent.h"

UBloodInventoryComponent::UBloodInventoryComponent()
{
	PrimaryComponentTick.bCanEverTick = false;
}

void UBloodInventoryComponent::AddMoney(int32 Amount)
{
	Money = FMath::Max(0, Money + Amount);
	OnMoneyChanged.Broadcast(Money);
}

bool UBloodInventoryComponent::SpendMoney(int32 Amount)
{
	if (Amount < 0 || Money < Amount)
	{
		return false;
	}
	Money -= Amount;
	OnMoneyChanged.Broadcast(Money);
	return true;
}

void UBloodInventoryComponent::AddItem(FName ItemId, int32 Count)
{
	if (ItemId.IsNone() || Count <= 0)
	{
		return;
	}
	int32& Slot = Items.FindOrAdd(ItemId);
	Slot += Count;
	OnInventoryChanged.Broadcast();
}

bool UBloodInventoryComponent::RemoveItem(FName ItemId, int32 Count)
{
	if (Count <= 0)
	{
		return false;
	}
	const int32* Found = Items.Find(ItemId);
	if (!Found || *Found < Count)
	{
		return false;
	}
	int32& Slot = Items.FindOrAdd(ItemId);
	Slot -= Count;
	if (Slot <= 0)
	{
		Items.Remove(ItemId);
	}
	OnInventoryChanged.Broadcast();
	return true;
}

int32 UBloodInventoryComponent::GetItemCount(FName ItemId) const
{
	const int32* Found = Items.Find(ItemId);
	return Found ? *Found : 0;
}

void UBloodInventoryComponent::SetMoneyAndItems(int32 NewMoney, const TMap<FName, int32>& NewItems)
{
	Money = FMath::Max(0, NewMoney);
	Items = NewItems;
	OnMoneyChanged.Broadcast(Money);
	OnInventoryChanged.Broadcast();
}
