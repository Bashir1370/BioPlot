import {Fragment} from 'react';
// Only explicit [label](https://...) links are supported. All other input
// remains escaped React text; no raw HTML, scripts or arbitrary Markdown.
export function safeBlogHref(value:string):boolean{
 if(!/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?(?:[/?#][^\s<>"'\\()]*)?$/i.test(value))return false;
 try{const u=new URL(value);return u.protocol==='https:'&&Boolean(u.hostname)&&!u.username&&!u.password;}catch{return false;}
}
export function BlogInlineText({value}:{value:string}){
 const parts=[];let cursor=0;
 for(const match of value.matchAll(/\[([^\[\]\r\n]+)\]\(([^()\s]+)\)/g)){
  const start=match.index??0;parts.push(<Fragment key={'t'+start}>{value.slice(cursor,start)}</Fragment>);
  parts.push(safeBlogHref(match[2])?<a key={'a'+start} href={match[2]} target="_blank" rel="noopener noreferrer">{match[1]}</a>:<Fragment key={'a'+start}>{match[0]}</Fragment>);
  cursor=start+match[0].length;
 }
 parts.push(<Fragment key="end">{value.slice(cursor)}</Fragment>);
 return <>{parts}</>;
}
