import React, {useEffect, useState} from "react";
import {Pressable, ScrollView, StyleSheet, Text, View} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {StatusBar} from "expo-status-bar";

const STARS = [[12,18],[22,44],[31,13],[45,30],[56,10],[65,28],[78,15],[89,38],[91,53],[9,64],[37,58],[71,62]];
const LANTERNS = [
  {x:"17%", top:83, tint:"#EDAB6F"},
  {x:"39%", top:42, tint:"#FFD29A"},
  {x:"60%", top:101, tint:"#F0A98D"},
  {x:"80%", top:65, tint:"#F3BD81"},
] as const;

export default function StartupLanterns({phase, error, retry}: {
  phase: "account" | "inbox"; error: string | null; retry?: () => void | Promise<void>;
}) {
  const [play, setPlay] = useState(false);
  const [slow, setSlow] = useState(false);
  const [lit, setLit] = useState<Record<number, boolean>>({});
  const [focused, setFocused] = useState<number | null>(null);
  useEffect(() => {
    const reveal = setTimeout(() => setPlay(true), 2200);
    const patience = setTimeout(() => setSlow(true), 9000);
    return () => { clearTimeout(reveal); clearTimeout(patience); };
  }, []);
  const allLit = LANTERNS.every((_, index) => lit[index]);

  return <SafeAreaView style={s.root} testID="startup-status">
    <StatusBar style="light"/>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={s.wordmark}>KUKU</Text>
      <View style={s.scene}>
        <View style={s.moon} pointerEvents="none"/>
        <View style={s.hillBack} pointerEvents="none"/>
        <View style={s.hillFront} pointerEvents="none"/>
        {STARS.map(([x,y]) => <View key={x} pointerEvents="none" style={[s.star,{left:`${x}%`,top:y*2}]}/>)}
        {LANTERNS.map(({x,top,tint}, index) => {
          const glowing = lit[index];
          const lantern = <>
            <View style={[s.halo, glowing && {backgroundColor:tint, opacity:.24}]}/>
            <View style={[s.handle, glowing && {borderColor:tint}]}/>
            <View style={[s.paper, glowing && {backgroundColor:tint, borderColor:tint}]}>
              <View style={[s.rib, glowing && {backgroundColor:"#6C382A"}]}/>
              <View style={[s.rib, glowing && {backgroundColor:"#6C382A"}]}/>
            </View>
            <View style={[s.base, glowing && {backgroundColor:tint}]}/>
          </>;
          const position = [s.lantern, {left:x,top}];
          return play && !error ? <Pressable key={x} testID={`startup-lantern-${index}`} accessibilityRole="button"
            accessibilityLabel={`Lantern ${index+1}`} accessibilityState={{selected:!!glowing}}
            onFocus={() => setFocused(index)} onBlur={() => setFocused(null)}
            onPress={() => setLit(previous => ({...previous,[index]:!previous[index]}))}
            style={[...position, focused === index && s.focus]}>
            {lantern}
          </Pressable> : <View key={x} pointerEvents="none" style={position}>{lantern}</View>;
        })}
      </View>
      <View style={s.copy} accessibilityLiveRegion="polite">
        <Text accessibilityRole="header" style={s.title}>{error ? "A moment longer." : "Opening your chats…"}</Text>
        <Text style={s.detail}>{error ?? (slow
          ? (phase === "account" ? "Still connecting. We’ll open your chats when they’re ready." : "You’re signed in. Your conversations are on their way.")
          : "A little closer, in a moment.")}</Text>
      </View>
      {error && retry ? <Pressable testID="startup-retry" accessibilityRole="button" onPress={() => void retry()}
        style={({pressed}) => [s.retry, pressed && {opacity:.8}]}>
        <Text style={s.retryText}>Try again</Text>
      </Pressable> : <Text style={s.hint}>{play ? (allLit ? "A little light looks good here." : "Tap a lantern to light it.") : " "}</Text>}
    </ScrollView>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  root:{flex:1,backgroundColor:"#211D28"},
  content:{flexGrow:1,justifyContent:"center",alignItems:"center",paddingHorizontal:24,paddingVertical:28,gap:16},
  wordmark:{color:"#F5C48C",fontWeight:"700",fontSize:12,letterSpacing:6,paddingLeft:6},
  scene:{width:"100%",maxWidth:380,height:198,backgroundColor:"#302636",borderRadius:26,overflow:"hidden",borderWidth:1,borderColor:"#59434C"},
  moon:{position:"absolute",width:74,height:74,borderRadius:37,backgroundColor:"#D69774",opacity:.22,top:20,left:"37%"},
  hillBack:{position:"absolute",width:"82%",height:126,borderRadius:130,backgroundColor:"#4A3544",top:125,left:"35%",transform:[{rotate:"-13deg"}]},
  hillFront:{position:"absolute",width:"110%",height:106,borderRadius:110,backgroundColor:"#392B3B",top:148,left:"-22%",transform:[{rotate:"11deg"}]},
  star:{position:"absolute",width:2,height:2,borderRadius:1,backgroundColor:"#D9B6A4",opacity:.65},
  lantern:{position:"absolute",width:46,height:58,marginLeft:-23,alignItems:"center",justifyContent:"center",borderRadius:12,borderWidth:1,borderColor:"transparent"},
  focus:{borderColor:"#FFD29A"},
  handle:{width:13,height:7,borderWidth:1,borderBottomWidth:0,borderTopLeftRadius:6,borderTopRightRadius:6,borderColor:"#CA9D95"},
  paper:{width:24,height:29,borderRadius:6,borderWidth:1,borderColor:"#AF8286",backgroundColor:"#624351",justifyContent:"space-evenly",flexDirection:"row",overflow:"hidden"},
  rib:{height:"100%",width:1,backgroundColor:"#AD7982",opacity:.35},
  base:{width:15,height:2,marginTop:2,backgroundColor:"#AC8081",borderRadius:1},
  halo:{position:"absolute",width:44,height:48,borderRadius:24,backgroundColor:"transparent"},
  copy:{alignItems:"center",gap:8,maxWidth:345},
  title:{color:"#FFF3E6",fontWeight:"600",fontSize:27,textAlign:"center"},
  detail:{color:"#DFC9CB",fontSize:15,lineHeight:22,textAlign:"center"},
  hint:{color:"#D3A99F",fontSize:13,lineHeight:20,minHeight:20,textAlign:"center"},
  retry:{minHeight:48,borderRadius:24,paddingHorizontal:26,justifyContent:"center",backgroundColor:"#F4C693"},
  retryText:{color:"#30212E",fontWeight:"700",fontSize:15},
});
