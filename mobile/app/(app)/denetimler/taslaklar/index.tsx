import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { ArrowLeft, ChevronRight, FileText } from "lucide-react-native";
import { Card, Screen, StatusView, Title } from "@/components/ui";
import { listInspectionDrafts } from "@/services/inspectionDraftService";
import { useAuth } from "@/providers/AuthProvider";
import { spacing, useTheme } from "@/constants/theme";
import type { InspectionDraft } from "@/types/inspection";
export default function Drafts(){const c=useTheme();const a=useAuth();const[items,setItems]=useState<InspectionDraft[]>([]);const[loading,setLoading]=useState(true);useFocusEffect(useCallback(()=>{let live=true;setLoading(true);void listInspectionDrafts(a.user!.id,a.activeWorkspace!.workspace_id!).then(x=>live&&setItems(x)).finally(()=>live&&setLoading(false));return()=>{live=false}},[a.activeWorkspace,a.user]));return <Screen scroll={false}><Pressable style={styles.back} onPress={()=>router.back()}><ArrowLeft color={c.primary}/><Text style={{color:c.primary,fontWeight:"800"}}>Denetimler</Text></Pressable><Title>Denetim Taslakları</Title><FlatList data={items} keyExtractor={x=>x.id} contentContainerStyle={styles.list} ListEmptyComponent={<StatusView loading={loading} icon="empty" title="Taslak bulunmuyor"/>} renderItem={({item})=><Pressable onPress={()=>router.push(`/(app)/denetimler/taslaklar/${item.id}` as never)}><Card><View style={styles.row}><FileText color={c.primary}/><View style={{flex:1,minWidth:0}}><Text style={{color:c.text,fontWeight:"800"}} numberOfLines={2}>{item.templateTitle||"Yeni denetim"}</Text><Text style={{color:c.muted}} numberOfLines={2}>{item.companyName||"Firma seçilmedi"} · Adım {item.step}/6</Text></View><ChevronRight color={c.muted}/></View></Card></Pressable>}/></Screen>}
const styles=StyleSheet.create({back:{minHeight:44,flexDirection:"row",alignItems:"center",gap:8,alignSelf:"flex-start"},list:{gap:12,paddingBottom:spacing.lg},row:{flexDirection:"row",alignItems:"center",gap:12}});
