import NotificationListener from "../src/NotificationListener";
import MessageSoundListener from "../src/MessageSoundListener";
import ChatRealtimeProvider from "../src/ChatRealtimeProvider";
import OngoingCallBanner from "../src/OngoingCallBanner";
import OutboxRunner from "../src/OutboxRunner";
import React, {useEffect, useState} from "react";
import { Stack, usePathname } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
const Fraunces_400Regular = require("@expo-google-fonts/fraunces/400Regular/Fraunces_400Regular.ttf");
const Fraunces_600SemiBold = require("@expo-google-fonts/fraunces/600SemiBold/Fraunces_600SemiBold.ttf");
const DMSans_400Regular = require("@expo-google-fonts/dm-sans/400Regular/DMSans_400Regular.ttf");
const DMSans_500Medium = require("@expo-google-fonts/dm-sans/500Medium/DMSans_500Medium.ttf");
const DMSans_600SemiBold = require("@expo-google-fonts/dm-sans/600SemiBold/DMSans_600SemiBold.ttf");
import { AuthProvider, useAuth } from "../src/AuthContext";
import { ThemeProvider, useTheme } from "../src/ThemeContext";
import { CallProvider } from "../src/CallContext";
import StartupLanterns from "../src/StartupLanterns";
import {InitialInboxContext, useInitialInbox} from "../src/initialInbox";

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_400Regular,
    Fraunces_600SemiBold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
  });

  const [fontFallback,setFontFallback]=useState(false);
  useEffect(()=>{
    if(fontsLoaded||fontError)return;
    const timer=setTimeout(()=>setFontFallback(true),2500);
    return()=>clearTimeout(timer);
  },[fontsLoaded,fontError]);
  const fontsReady = fontsLoaded || !!fontError || fontFallback;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <AuthProvider>
          <ChatRealtimeProvider>
          <OutboxRunner />
          <NotificationListener />
          <MessageSoundListener />
          <ThemedStack fontsReady={fontsReady} />
          </ChatRealtimeProvider>
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function ThemedStack({fontsReady}: {fontsReady: boolean}) {
  const { c } = useTheme();
  const {user, restoring, connectionNotice, refresh} = useAuth();
  const path = usePathname();
  const verified = !!user?.email_verified;
  // Explicit deep links keep their own destination; the normal entry waits for
  // an authenticated inbox, never for a socket handshake.
  const defaultEntry = path === "/" || path === "/login";
  const inbox = useInitialInbox(!restoring && verified && user?.onboarding_complete !== false ? user?.id : undefined, defaultEntry);
  const waitingForAccount = user === undefined || (restoring && user !== null);
  const waitingForInbox = inbox.waiting;
  if (waitingForAccount || waitingForInbox || !fontsReady) {
    const error = waitingForAccount ? connectionNotice : waitingForInbox ? inbox.error : null;
    return <StartupLanterns error={error} retry={error ? (waitingForAccount ? refresh : inbox.retry) : undefined}
      phase={waitingForInbox ? "inbox" : "account"}/>;
  }
  return (
    <InitialInboxContext.Provider value={inbox.seed}>
    <CallProvider>
      <StatusBar style={c.isDark ? "light" : "dark"} />
      <Stack screenOptions={{headerShown: false, contentStyle: {backgroundColor: c.bg}, animation: "fade"}}>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="login" />
          <Stack.Screen name="recover" />
        </Stack.Protected>
        <Stack.Protected guard={!!user && !verified}>
          <Stack.Screen name="verify" />
        </Stack.Protected>
        <Stack.Protected guard={verified}>
          <Stack.Screen name="onboarding" />
          <Stack.Protected guard={user?.onboarding_complete !== false}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="chat/[id]" options={{animation: "slide_from_right"}} />
            <Stack.Screen name="call/[id]" options={{presentation: "fullScreenModal", animation: "fade"}} />
            <Stack.Screen name="new-message" options={{presentation: "transparentModal", animation: "slide_from_bottom"}} />
            <Stack.Screen name="account" options={{animation: "slide_from_right"}} />
            <Stack.Screen name="appearance" options={{animation: "slide_from_right"}} />
            <Stack.Screen name="invite" />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="call-settings" />
            <Stack.Screen name="privacy" />
            <Stack.Screen name="credits" />
            <Stack.Screen name="space/[id]" options={{presentation: "fullScreenModal", animation: "slide_from_bottom"}} />
            <Stack.Screen name="space/create" options={{presentation: "modal", animation: "slide_from_bottom"}} />
          </Stack.Protected>
        </Stack.Protected>
      </Stack>
      <OngoingCallBanner />
    </CallProvider>
    </InitialInboxContext.Provider>
  );
}

