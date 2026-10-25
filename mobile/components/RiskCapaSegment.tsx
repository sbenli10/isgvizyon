import { Pressable,StyleSheet,Text,View } from "react-native";
import { router } from "expo-router";
import { useTheme } from "@/constants/theme";
export function RiskCapaSegment({active}:{active:"risks"|"capas"}){const c=useTheme();return <View style={[s.wrap,{borderColor:c.border,backgroundColor:c.surfaceMuted}]}>{[["risks","Riskler"],["capas","DÖF’ler"]].map(([key,label])=><Pressable key={key} accessibilityRole="tab" accessibilityState={{selected:active===key}} style={[s.item,active===key&&{backgroundColor:c.surface}]} onPress={()=>router.replace((key==="risks"?"/(app)/(tabs)/riskler":"/(app)/dof") as never)}><Text style={{color:active===key?c.primary:c.muted,fontWeight:"800"}}>{label}</Text></Pressable>)}</View>}
const s=StyleSheet.create({wrap:{minHeight:48,borderWidth:1,borderRadius:14,padding:3,flexDirection:"row"},item:{flex:1,minWidth:0,minHeight:40,borderRadius:11,alignItems:"center",justifyContent:"center"}});
