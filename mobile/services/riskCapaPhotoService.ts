import * as ImagePicker from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { randomUUID } from "expo-crypto";
import { supabase } from "@/lib/supabase";
import { AppError, toAppError } from "@/lib/errors";
import { CAPA_EVIDENCE_BUCKET, MAX_MOBILE_EVIDENCE_BYTES, RISK_PHOTO_BUCKET } from "@/lib/riskCapaRules";
import { persistActionPhoto } from "./riskCapaDraftService";
import type { DraftPhoto } from "@/types/inspection";

async function prepare(asset:ImagePicker.ImagePickerAsset,draftId:string):Promise<DraftPhoto>{const result=await manipulateAsync(asset.uri,[{resize:{width:1600}}],{compress:0.72,format:SaveFormat.JPEG});const size=new File(result.uri).size;if(size<=0||size>MAX_MOBILE_EVIDENCE_BYTES)throw new AppError("data","Fotoğraf 5 MB’dan küçük olmalıdır.");const localUri=await persistActionPhoto(draftId,result.uri);return{id:randomUUID(),localUri,mimeType:"image/jpeg",size,description:"",uploadedPath:null};}
export async function selectPrivateEvidence(draftId:string,camera:boolean){const permission=camera?await ImagePicker.requestCameraPermissionsAsync():await ImagePicker.requestMediaLibraryPermissionsAsync();if(!permission.granted)throw new AppError("camera",camera?"Kamera izni verilmedi.":"Fotoğraf erişim izni verilmedi.");const result=camera?await ImagePicker.launchCameraAsync({mediaTypes:["images"],allowsEditing:false,quality:1,exif:false}):await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsEditing:false,quality:1,exif:false,allowsMultipleSelection:false});const asset=result.assets?.[0];return result.canceled||!asset?null:prepare(asset,draftId);}
export async function uploadPrivateEvidence(photo:DraftPhoto,kind:"risk"|"capa",userId:string,workspaceId:string,clientMutationId:string){const bucket=kind==="risk"?RISK_PHOTO_BUCKET:CAPA_EVIDENCE_BUCKET;const path=kind==="risk"?`${userId}/${workspaceId}/${clientMutationId}/${photo.id}.jpg`:`${workspaceId}/${userId}/${clientMutationId}/${photo.id}.jpg`;const body=await new File(photo.localUri).arrayBuffer();const{error}=await supabase.storage.from(bucket).upload(path,body,{contentType:"image/jpeg",upsert:true});if(error)throw toAppError(error,"Fotoğraf yüklenemedi.");return path;}
export async function removeUploadedEvidence(kind:"risk"|"capa",path:string){const bucket=kind==="risk"?RISK_PHOTO_BUCKET:CAPA_EVIDENCE_BUCKET;await supabase.storage.from(bucket).remove([path]);}
