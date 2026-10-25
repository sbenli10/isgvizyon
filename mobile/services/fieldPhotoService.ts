import * as ImagePicker from "expo-image-picker";
import { manipulateAsync,SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { randomUUID } from "expo-crypto";
import { supabase } from "@/lib/supabase";
import { AppError,toAppError } from "@/lib/errors";
import { persistVisitPhoto } from "./fieldDraftService";
import type { DraftPhoto } from "@/types/inspection";
const MAX=5*1024*1024;
export async function selectVisitPhoto(draftId:string,camera:boolean):Promise<DraftPhoto|null>{const permission=camera?await ImagePicker.requestCameraPermissionsAsync():await ImagePicker.requestMediaLibraryPermissionsAsync();if(!permission.granted)throw new AppError("camera",camera?"Kamera izni verilmedi.":"Fotoğraf erişim izni verilmedi.");const result=camera?await ImagePicker.launchCameraAsync({mediaTypes:["images"],quality:1,exif:false}):await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],quality:1,exif:false});const asset=result.assets?.[0];if(result.canceled||!asset)return null;const converted=await manipulateAsync(asset.uri,[{resize:{width:1600}}],{compress:.72,format:SaveFormat.JPEG});const size=new File(converted.uri).size;if(size<=0||size>MAX)throw new AppError("data","Fotoğraf 5 MB’dan küçük olmalıdır.");return{id:randomUUID(),localUri:await persistVisitPhoto(draftId,converted.uri),mimeType:"image/jpeg",size,description:"",uploadedPath:null};}
export async function uploadVisitPhoto(photo:DraftPhoto,userId:string,workspaceId:string,mutationId:string){const path=`${workspaceId}/${userId}/${mutationId}/${photo.id}.jpg`,body=await new File(photo.localUri).arrayBuffer(),{error}=await supabase.storage.from("osgb-visit-evidence").upload(path,body,{contentType:"image/jpeg",upsert:true});if(error)throw toAppError(error,"Ziyaret kanıtı yüklenemedi.");return path;}
export async function removeVisitPhotos(paths:string[]){if(paths.length)await supabase.storage.from("osgb-visit-evidence").remove(paths);}
