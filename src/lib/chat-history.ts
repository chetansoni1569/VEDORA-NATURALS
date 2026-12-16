export type ChatHistoryItem={role:"user"|"assistant";content:string};
type HistoryMessage={role:"user"|"assistant";content?:string;error?:boolean;response?:{understanding:{summary:string}};webFallback?:{answer:string}};

export function buildChatHistory(messages:HistoryMessage[],currentText:string,limit=8):ChatHistoryItem[]{
 const prior=messages.filter(message=>!message.error).slice(-limit).flatMap(message=>{
  const content=message.content||message.response?.understanding.summary||message.webFallback?.answer||"";
  return content.trim()?[{role:message.role,content:content.trim().slice(0,3000)}]:[];
 });
 return [...prior,{role:"user",content:currentText.trim()}];
}
