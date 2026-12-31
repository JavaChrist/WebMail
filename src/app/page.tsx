"use client"; // ✅ Obligatoire pour `useEffect` et `useState`

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { auth } from "@/config/firebase";
import { useSettings } from "@/context/SettingsContext";

export default function Home() {
  const router = useRouter();
  const { settings, ready } = useSettings();
  const { startPage } = settings.general;

  useEffect(() => {
    if (!ready) return;
    const unsubscribe = auth.onAuthStateChanged((user) => {
      router.replace(user ? startPage : "/login");
    });

    return () => unsubscribe();
  }, [router, ready, startPage]);

  return (
    <div className="flex items-center justify-center h-screen">
      <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-accent-text" />
    </div>
  );
}
