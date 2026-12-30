// Copyright BLOODWORLD project. See Docs/BUILD_INSTRUCTIONS.md.

#include "BloodIntegration/BloodWorldData.h"
#include "BloodWorld.h"
#include "Misc/FileHelper.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"

namespace
{
	bool ReadPoint(const TSharedPtr<FJsonValue>& Value, FVector2D& OutPoint)
	{
		if (!Value.IsValid() || Value->Type != EJson::Array)
		{
			return false;
		}
		const TArray<TSharedPtr<FJsonValue>>& Arr = Value->AsArray();
		if (Arr.Num() != 2 || !Arr[0].IsValid() || !Arr[1].IsValid())
		{
			return false;
		}
		OutPoint = FVector2D((float)Arr[0]->AsNumber(), (float)Arr[1]->AsNumber());
		return true;
	}

	bool ReadPointArray(const TSharedPtr<FJsonObject>& Obj, const TCHAR* FieldName, TArray<FVector2D>& OutPoints)
	{
		OutPoints.Reset();
		if (!Obj->HasField(FieldName))
		{
			return true; // optional where the contract allows it; presence validated by caller/tests
		}
		const TArray<TSharedPtr<FJsonValue>>& Arr = Obj->GetArrayField(FieldName);
		OutPoints.Reserve(Arr.Num());
		for (const TSharedPtr<FJsonValue>& V : Arr)
		{
			FVector2D P;
			if (!ReadPoint(V, P))
			{
				return false;
			}
			OutPoints.Add(P);
		}
		return true;
	}

	FString GetStr(const TSharedPtr<FJsonObject>& Obj, const TCHAR* FieldName, const TCHAR* DefaultValue = TEXT(""))
	{
		return Obj->HasField(FieldName) ? Obj->GetStringField(FieldName) : FString(DefaultValue);
	}

	float GetNum(const TSharedPtr<FJsonObject>& Obj, const TCHAR* FieldName, float DefaultValue = 0.0f)
	{
		return Obj->HasField(FieldName) ? (float)Obj->GetNumberField(FieldName) : DefaultValue;
	}
}

float FBloodWorldData::GroundHeightM(const FVector2D& MeterXZ) const
{
	if (Cells <= 0 || CellM <= 0.0f || ElevationM.Num() < Cells * Cells)
	{
		return 0.0f;
	}
	const int32 CX = FMath::Clamp(FMath::FloorToInt(MeterXZ.X / CellM), 0, Cells - 1);
	const int32 CZ = FMath::Clamp(FMath::FloorToInt(MeterXZ.Y / CellM), 0, Cells - 1);
	return ElevationM[CZ * Cells + CX];
}

bool FBloodWorldData::LoadFromFile(const FString& AbsolutePath, FBloodWorldData& OutData, FString& OutError)
{
	FString JsonText;
	if (!FFileHelper::LoadFileToString(JsonText, *AbsolutePath))
	{
		OutError = FString::Printf(TEXT("Could not read world data file: %s"), *AbsolutePath);
		return false;
	}
	return ParseFromJson(JsonText, OutData, OutError);
}

bool FBloodWorldData::ParseFromJson(const FString& JsonText, FBloodWorldData& OutData, FString& OutError)
{
	TSharedPtr<FJsonObject> Root;
	const TSharedRef<TJsonReader<>> Reader = TJsonReaderFactory<>::Create(JsonText);
	if (!FJsonSerializer::Deserialize(Reader, Root) || !Root.IsValid())
	{
		OutError = TEXT("World data is not valid JSON.");
		return false;
	}

	FBloodWorldData Data;
	Data.SchemaVersion = Root->HasField(TEXT("schemaVersion")) ? Root->GetIntegerField(TEXT("schemaVersion")) : 0;
	if (Data.SchemaVersion != 1)
	{
		OutError = FString::Printf(TEXT("Unsupported world schemaVersion %d (expected 1). Regenerate with BloodCore."), Data.SchemaVersion);
		return false;
	}
	Data.Seed = Root->GetIntegerField(TEXT("seed"));

	if (const TSharedPtr<FJsonObject> WorldObj = Root->GetObjectField(TEXT("world")))
	{
		Data.WorldSizeM = GetNum(WorldObj, TEXT("sizeM"), 2400.0f);
		Data.Cells = (int32)GetNum(WorldObj, TEXT("cells"), 0.0f);
		Data.CellM = GetNum(WorldObj, TEXT("cellM"), 50.0f);
	}

	if (Root->HasField(TEXT("elevationM")))
	{
		for (const TSharedPtr<FJsonValue>& V : Root->GetArrayField(TEXT("elevationM")))
		{
			Data.ElevationM.Add((float)V->AsNumber());
		}
	}
	if (Root->HasField(TEXT("biomes")))
	{
		for (const TSharedPtr<FJsonValue>& V : Root->GetArrayField(TEXT("biomes")))
		{
			Data.Biomes.Add(V->AsString());
		}
	}

	auto Fail = [&OutError](const TCHAR* What) {
		OutError = FString::Printf(TEXT("World data parse error in %s."), What);
		return false;
	};

	for (const TSharedPtr<FJsonValue>& V : Root->GetArrayField(TEXT("zones")))
	{
		const TSharedPtr<FJsonObject> Z = V->AsObject();
		FBloodZoneData Zone;
		Zone.Id = GetStr(Z, TEXT("id"));
		Zone.Kind = GetStr(Z, TEXT("kind"));
		FVector2D Center;
		if (!ReadPoint(Z->TryGetField(TEXT("centerM")), Center))
		{
			return Fail(TEXT("zones.centerM"));
		}
		Zone.CenterM = Center;
		Zone.RadiusM = GetNum(Z, TEXT("radiusM"));
		Data.Zones.Add(Zone);
	}

	if (const TSharedPtr<FJsonObject> River = Root->GetObjectField(TEXT("river")))
	{
		if (!ReadPointArray(River, TEXT("pointsM"), Data.RiverPointsM))
		{
			return Fail(TEXT("river.pointsM"));
		}
		Data.RiverWidthM = GetNum(River, TEXT("widthM"), 26.0f);
	}

	for (const TSharedPtr<FJsonValue>& V : Root->GetArrayField(TEXT("roads")))
	{
		const TSharedPtr<FJsonObject> R = V->AsObject();
		FBloodRoadData Road;
		Road.Id = GetStr(R, TEXT("id"));
		Road.Kind = GetStr(R, TEXT("kind"));
		if (!ReadPointArray(R, TEXT("pointsM"), Road.PointsM))
		{
			return Fail(TEXT("roads.pointsM"));
		}
		if (R->HasField(TEXT("bridges")))
		{
			for (const TSharedPtr<FJsonValue>& BV : R->GetArrayField(TEXT("bridges")))
			{
				Road.Bridges.Add((int32)BV->AsNumber());
			}
		}
		Data.Roads.Add(Road);
	}

	for (const TSharedPtr<FJsonValue>& V : Root->GetArrayField(TEXT("buildings")))
	{
		const TSharedPtr<FJsonObject> B = V->AsObject();
		FBloodBuildingData Building;
		Building.Id = GetStr(B, TEXT("id"));
		Building.Kind = GetStr(B, TEXT("kind"));
		Building.ZoneId = GetStr(B, TEXT("zoneId"));
		if (!ReadPoint(B->TryGetField(TEXT("posM")), Building.PosM))
		{
			return Fail(TEXT("buildings.posM"));
		}
		FVector2D Size;
		if (ReadPoint(B->TryGetField(TEXT("sizeM")), Size))
		{
			Building.SizeM = Size;
		}
		Building.HeightM = GetNum(B, TEXT("heightM"), 10.0f);
		Building.RotDeg = GetNum(B, TEXT("rotDeg"), 0.0f);
		Data.Buildings.Add(Building);
	}

	for (const TSharedPtr<FJsonValue>& V : Root->GetArrayField(TEXT("vegetation")))
	{
		const TSharedPtr<FJsonObject> Veg = V->AsObject();
		FBloodVegetationData Item;
		Item.Kind = GetStr(Veg, TEXT("kind"), TEXT("tree"));
		Item.Scale = GetNum(Veg, TEXT("scale"), 1.0f);
		if (!ReadPoint(Veg->TryGetField(TEXT("posM")), Item.PosM))
		{
			return Fail(TEXT("vegetation.posM"));
		}
		Data.Vegetation.Add(Item);
	}

	if (const TSharedPtr<FJsonObject> Spawns = Root->GetObjectField(TEXT("spawns")))
	{
		FVector2D PlayerPos;
		if (!ReadPoint(Spawns->TryGetField(TEXT("player")), PlayerPos))
		{
			return Fail(TEXT("spawns.player"));
		}
		Data.PlayerSpawnM = PlayerPos;

		if (Spawns->HasField(TEXT("vehicles")))
		{
			for (const TSharedPtr<FJsonValue>& V : Spawns->GetArrayField(TEXT("vehicles")))
			{
				const TSharedPtr<FJsonObject> Vehicle = V->AsObject();
				FBloodVehicleSpawnData Spawn;
				Spawn.Kind = GetStr(Vehicle, TEXT("kind"), TEXT("car"));
				Spawn.RotDeg = GetNum(Vehicle, TEXT("rotDeg"), 0.0f);
				if (!ReadPoint(Vehicle->TryGetField(TEXT("posM")), Spawn.PosM))
				{
					return Fail(TEXT("spawns.vehicles.posM"));
				}
				Data.Vehicles.Add(Spawn);
			}
		}
		if (Spawns->HasField(TEXT("npcs")))
		{
			for (const TSharedPtr<FJsonValue>& V : Spawns->GetArrayField(TEXT("npcs")))
			{
				const TSharedPtr<FJsonObject> NPC = V->AsObject();
				FBloodNPCSpawnData Spawn;
				Spawn.Role = GetStr(NPC, TEXT("role"), TEXT("pedestrian"));
				if (!ReadPoint(NPC->TryGetField(TEXT("posM")), Spawn.PosM))
				{
					return Fail(TEXT("spawns.npcs.posM"));
				}
				Data.NPCs.Add(Spawn);
			}
		}
		ReadPointArray(Spawns, TEXT("wildlife"), Data.Wildlife);
		if (Spawns->HasField(TEXT("pickups")))
		{
			for (const TSharedPtr<FJsonValue>& V : Spawns->GetArrayField(TEXT("pickups")))
			{
				const TSharedPtr<FJsonObject> Pickup = V->AsObject();
				FBloodPickupSpawnData Spawn;
				Spawn.Kind = GetStr(Pickup, TEXT("kind"), TEXT("money"));
				if (!ReadPoint(Pickup->TryGetField(TEXT("posM")), Spawn.PosM))
				{
					return Fail(TEXT("spawns.pickups.posM"));
				}
				Data.Pickups.Add(Spawn);
			}
		}
	}

	for (const TSharedPtr<FJsonValue>& V : Root->GetArrayField(TEXT("missions")))
	{
		const TSharedPtr<FJsonObject> M = V->AsObject();
		FBloodMissionData Mission;
		Mission.Id = GetStr(M, TEXT("id"));
		Mission.Title = GetStr(M, TEXT("title"));
		Mission.RewardMoney = (int32)GetNum(M, TEXT("rewardMoney"), 0.0f);
		Mission.bRequiresVehicle = M->HasField(TEXT("requiresVehicle")) && M->GetBoolField(TEXT("requiresVehicle"));
		if (!ReadPoint(M->TryGetField(TEXT("objectiveM")), Mission.ObjectiveM))
		{
			return Fail(TEXT("missions.objectiveM"));
		}
		Data.Missions.Add(Mission);
	}

	if (!Data.IsValid())
	{
		OutError = TEXT("World data failed validation (schema/cells/zones).");
		return false;
	}

	OutData = Data;
	UE_LOG(LogBloodWorld, Log, TEXT("BloodCore world loaded: seed=%d zones=%d buildings=%d roads=%d veg=%d npcs=%d"),
		Data.Seed, Data.Zones.Num(), Data.Buildings.Num(), Data.Roads.Num(), Data.Vegetation.Num(), Data.NPCs.Num());
	return true;
}
