import * as Location from "expo-location";
import { AppError } from "@/lib/errors";
import type { OneShotLocation } from "@/types/field";
export async function getOptionalVisitLocation():Promise<OneShotLocation>{const permission=await Location.requestForegroundPermissionsAsync();if(permission.status!=="granted")return null;try{const value=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});return{latitude:value.coords.latitude,longitude:value.coords.longitude,accuracy:value.coords.accuracy,recordedAt:new Date(value.timestamp).toISOString()};}catch{throw new AppError("data","Konum alınamadı. Konumsuz devam edebilirsiniz.");}}
