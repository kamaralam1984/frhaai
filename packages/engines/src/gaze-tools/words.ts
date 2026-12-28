/** Common words for the on-screen keyboards. */
export const COMMON_EN = "the be to of and a in that have i it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is are was am were been has had did does said yes please thank thanks sorry help water food hungry thirsty pain doctor medicine bathroom toilet tired sleep cold hot happy sad mother father mom dad brother sister son daughter wife husband friend home today tomorrow yesterday morning evening night later soon wait stop more less again call phone tv music light fan open close turn off on hello hi bye love okay fine".split(" ");
export const COMMON_HI = "मैं मुझे मेरा मेरी आप तुम हम है हैं था थी हूँ हो क्या कहाँ कब कैसे क्यों नहीं हाँ ठीक अच्छा बहुत थोड़ा पानी खाना दवाई दर्द डॉक्टर बाथरूम नींद ठंड गर्मी माँ पापा भाई बहन बेटा बेटी दोस्त घर आज कल सुबह शाम रात अभी बाद में रुको चाहिए जाना आना देना लेना करना बोलो सुनो धन्यवाद कृपया मदद टीवी पंखा लाइट बंद चालू फोन प्यार नमस्ते".split(" ");

/** Completions for the word being typed, without any personal vocabulary. */
export function suggestCommon(prefix: string, n = 4): string[] {
  const p = prefix.toLowerCase();
  if (!p) return [];
  const list = /[\u0900-\u097f]/.test(p) ? COMMON_HI : COMMON_EN;
  return list.filter((w) => w.startsWith(p) && w !== p).slice(0, n);
}
