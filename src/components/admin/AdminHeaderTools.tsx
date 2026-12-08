import React, { useEffect, useRef, useState } from 'react';
import { Bell, Search, X } from 'lucide-react';
import { api } from '../../lib/api';
import { User } from '../../types';

export const AdminNotificationButton: React.FC<{ user: User | null; unreadCount: number; onNavigate: (tab: string) => void }> = ({ user, unreadCount, onNavigate }) => {
  const canSee = user?.role === 'admin' && (!user.staffRole || user.staffRole === 'super_admin' || !!user.permissions?.includes('manage_notifications'));
  if(!canSee)return null;
  return <button type="button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} title="Open Smart Alerts" onClick={() => onNavigate('notifications')} className="relative rounded-full border border-[#E8DDD5] p-2.5 text-[#5B112B] hover:bg-[#F6F1EC]">
    <Bell className="h-4 w-4" />
    {unreadCount > 0 && <span className="typo-badge typo-num absolute -right-1 -top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-[#742D49] px-1 text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
  </button>;
};

export const AdminGlobalSearch: React.FC<{ user: User|null; onSelect: (result: {type:string;id:string;label:string;detail?:string;targetTab:string})=>void }> = ({user,onSelect}) => {
  const [query,setQuery]=useState('');const [results,setResults]=useState<{type:string;id:string;label:string;detail?:string;targetTab:string}[]>([]);const [open,setOpen]=useState(false);const [mobileOpen,setMobileOpen]=useState(false);const [loading,setLoading]=useState(false);const [error,setError]=useState('');const timer=useRef<number | undefined>(undefined);const wrapper=useRef<HTMLDivElement>(null);const input=useRef<HTMLInputElement>(null);
  const canSearch=(user?.role==='admin')&&(user.staffRole==='super_admin'||user.staffRole==='admin'||!!user.permissions?.includes('view_overview'));
  useEffect(()=>{window.clearTimeout(timer.current);if(!canSearch||query.trim().length<2){setResults([]);setOpen(false);return;}timer.current=window.setTimeout(async()=>{setLoading(true);try{const response=await api.adminSearch(query.trim());setResults(response.results);setError('');setOpen(true);}catch(cause){setError((cause as Error).message||'Search failed.');setResults([]);setOpen(true);}finally{setLoading(false);}},280);return()=>window.clearTimeout(timer.current);},[query,canSearch]);
  useEffect(()=>{const close=(event:MouseEvent)=>{if(!wrapper.current?.contains(event.target as Node)){setOpen(false);setMobileOpen(false);}};document.addEventListener('mousedown',close);return()=>document.removeEventListener('mousedown',close);},[]);
  useEffect(()=>{if(mobileOpen)input.current?.focus();},[mobileOpen]);
  if(!canSearch)return null;
  return <>
    {mobileOpen&&<button type="button" aria-label="Close search" onClick={()=>{setMobileOpen(false);setOpen(false);}} className="fixed inset-x-0 bottom-0 top-[68px] z-40 bg-[#32101E]/10 sm:hidden"/>}
    <div ref={wrapper} className={`relative block ${mobileOpen?'fixed left-4 right-4 top-[76px] z-50 sm:static sm:left-auto sm:right-auto sm:top-auto':''}`}>
      {!mobileOpen&&<button type="button" aria-label="Open admin search" onClick={()=>setMobileOpen(true)} className="grid h-9 w-9 place-items-center rounded-full border border-[#E8DDD5] bg-white text-[#5B112B] sm:hidden"><Search className="h-4 w-4"/></button>}
      <div className={`flex items-center gap-2 rounded-full border border-[#e9ded5] bg-white px-3 py-2 focus-within:border-[#C5A46D] ${mobileOpen?'w-full sm:w-52 lg:w-64':'hidden sm:flex sm:w-52 lg:w-64'}`}>
        <Search className="h-3.5 w-3.5 shrink-0 text-[#9a897f]"/><input ref={input} value={query} onFocus={()=>results.length&&setOpen(true)} onChange={(e)=>setQuery(e.target.value)} onKeyDown={(e)=>{if(e.key==='Escape'){setOpen(false);setMobileOpen(false);}if(e.key==='Enter'&&results[0]){onSelect(results[0]);setOpen(false);setMobileOpen(false);}}} placeholder="Search admin records…" aria-label="Search admin records" className="typo-input w-full min-w-0 bg-transparent outline-none placeholder:text-[#a08e83]"/>
        {query&&<button type="button" onClick={()=>{setQuery('');setOpen(false)}} aria-label="Clear search"><X size={12}/></button>}
        {mobileOpen&&<button type="button" onClick={()=>{setMobileOpen(false);setOpen(false);}} aria-label="Close search" className="sm:hidden"><X size={15}/></button>}
      </div>
      {open&&<div className="absolute right-0 z-50 mt-2 w-full overflow-hidden rounded-2xl border border-[#E8DDD5] bg-[#fffdfa] shadow-2xl sm:w-80">{loading?<p className="typo-body-sm p-4 text-[#88786e]">Searching…</p>:error?<p role="alert" className="typo-body-sm p-4 text-rose-700">{error}</p>:results.length?results.map((result,index)=><button key={`${result.type}-${result.id}-${index}`} type="button" onClick={()=>{onSelect(result);setOpen(false);setMobileOpen(false);setQuery('');}} className="flex w-full items-center justify-between gap-3 border-b border-[#f0e9e2] px-4 py-3 text-left hover:bg-[#fbf6f0]"><span className="min-w-0"><span className="typo-body-sm block truncate font-semibold text-[#49352f]">{result.label}</span>{result.detail&&<span className="typo-caption block truncate text-[#88786e]">{result.detail}</span>}</span><span className="typo-badge shrink-0 rounded-full bg-[#f4ede6] px-2 py-1 text-[#795d55]">{result.type}</span></button>):<p className="typo-body-sm p-4 text-[#88786e]">No authorized matches.</p>}</div>}
    </div>
  </>;
};
