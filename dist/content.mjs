export const icons={
  Text:'M4 5h16M12 5v14M8 19h8',
  'Website link':'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  Email:'M3 5h18v14H3zM3 6l9 7 9-7',
  'Phone number':'M4 3h5l1 5-3 2q2 5 7 7l2-3 5 1v5C12 23 1 12 4 3Z',
  Coordinates:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  Number:'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17',
  Code:'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  Emoji:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 14q4 5 8 0M9 9v1M15 9v1',
  'Calendar event':'M4 5h16v16H4zM8 3v4M16 3v4M4 10h16'
}
// Only inspect a trimmed copy. Neither recognition nor display changes the payload.
export function identify(value){
  const s=value.trim()
  const scheme=/^https?:\/\//i.test(s)
  const bare=/^(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}(?::\d+)?(?:[/?#]|$)/u.test(s)
  if((scheme||bare)&&!/\s/.test(s)){
    try{
      const url=new URL(scheme?s:'https://'+s)
      if(url.hostname)return {kind:'Website link',domain:url.hostname}
    }catch{}
  }
  if(/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u.test(s))return {kind:'Email'}
  const point=s.match(/^([+-]?\d{1,3}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)$/)
  if(point&&Math.abs(point[1])<=90&&Math.abs(point[2])<=180)return {kind:'Coordinates'}
  if(/^\d{4}-\d\d-\d\d$/.test(s))return {kind:'Text'}
  if(/^(?:tel:)?\+?[\d(][\d ().-]*\d$/i.test(s)&&/^(?:tel:|\+)|[ ()-]/i.test(s)&&/^\d{7,15}$/.test(s.replace(/\D/g,'')))return {kind:'Phone number'}
  if(/^[+-]?\p{Nd}+(?:\.\p{Nd}+)?$/u.test(s))return {kind:'Number'}
  if(/^BEGIN:(?:VCALENDAR|VEVENT)\s/i.test(s))return {kind:'Calendar event'}
  if(/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\uFE0F|\u200D|\s|[0-9#*]\uFE0F?\u20E3)+$/u.test(s)&&/\p{Emoji}/u.test(s))return {kind:'Emoji'}
  if(/^(?:\x60{3}|(?:const|let|var)\s+[\w$]+\s*=|(?:function|def)\s+\w+\s*\(|(?:console\.log|print)\(|<\w+[^>]*>|SELECT\s+.+\s+FROM\s+)/i.test(s))return {kind:'Code'}
  if(s.startsWith('{')||s.startsWith('[')){
    try{JSON.parse(s);return {kind:'Code'}}catch{}
  }
  return {kind:'Text'}
}
