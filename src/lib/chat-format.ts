export type ChatTextBlock=
 | {type:"paragraph";text:string}
 | {type:"heading";text:string}
 | {type:"bullet-list";items:string[]}
 | {type:"numbered-list";items:string[]};

/** Turns common assistant Markdown into semantic chat content without interpreting arbitrary HTML. */
export function formatAssistantText(text:string):ChatTextBlock[]{
 const blocks:ChatTextBlock[]=[],lines=text.split(/\r?\n/);let mode:"paragraph"|"bullet-list"|"numbered-list"|null=null,items:string[]=[];
 const clean=(value:string)=>value.replace(/\*\*(.+?)\*\*/g,"$1").replace(/__(.+?)__/g,"$1").trim();
 const flush=()=>{
  if(!mode||!items.length){mode=null;items=[];return;}
  if(mode==="paragraph")blocks.push({type:"paragraph",text:items.join("\n")});
  else blocks.push({type:mode,items:[...items]});
  mode=null;items=[];
 };
 for(const rawLine of lines){
  const line=rawLine.trim();if(!line){flush();continue;}
  const heading=line.match(/^#{1,3}\s+(.+?)\s*#*$/);
  if(heading){flush();blocks.push({type:"heading",text:clean(heading[1])});continue;}
  const bullet=line.match(/^[-*•]\s+(.+)$/);
  const numbered=line.match(/^\d+[.)]\s+(.+)$/);
  const nextMode=bullet?"bullet-list":numbered?"numbered-list":"paragraph";
  if(mode!==nextMode)flush();
  mode=nextMode;items.push(clean((bullet||numbered)?.[1]||line));
 }
 flush();return blocks;
}
