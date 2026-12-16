import type {Metadata} from "next";import "./globals.css";import "./advanced-chat.css";import {Shell} from "@/components/Store";
export const metadata:Metadata={title:"VEDORA NATURALS — Ancient Wisdom. Intelligent Wellness.",description:"Explore a thoughtful wellness platform rooted in traditional knowledge and designed with transparency."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><Shell>{children}</Shell></body></html>}
