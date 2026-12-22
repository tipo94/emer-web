export const route=[11,0,1,2,3,4,5,6,7,8,9];
export const locations='ashwood depths mountain mountain kiri castle sky gloom final final dojo maple ayame ayame ayame ayame fox wind island caldera pond'.split(' ');
export const score='Cedars Cave Tenrai Sogen Kiri Guardian SkyKeep Danger Dominion Guardian Dojo Siege Kiri Tenrai Cedars Danger Kiri SkyKeep Tenrai Guardian Cave'.split(' ');
export const enemies=[1,3,4,5,6,7,8,9,10,11,13,12,14,15,16,17,18,19,20,21,22];
export function words(fr){
 const t=(en,f)=>fr?f:en;
 const names=t(['','Ash scout','Bramble','Raiko','Tenrai','Sōgen','Kage','Aldren','Kōrin','Black guard','The Marshal','Demon of Night','Aldren','Jade','White Wolf','Wind Crane','Spirit Stag','Snow Leopard','Kohaku','Arashi','Ganryū','Ryūka','Isogane'],['','Éclaireur','Ronce','Raiko','Tenrai','Sōgen','Kage','Aldren','Kōrin','Garde noir','Le Maréchal','Démon de la nuit','Aldren','Jade','Loup blanc','Grue du vent','Cerf des esprits','Panthère des neiges','Kohaku','Arashi','Ganryū','Ryūka','Isogane']);
 const places=t(['Ashwood Pass','The Witch’s Cave','Flight of Tenrai','The Last Lesson','Valley of Kiri','A Father’s Debt','Celestial Palace','The Black Citadel','The Marshal','Nightfall','Training Hall','The Siege'],['Col des Cendres','La grotte de la sorcière','L’envol de Tenrai','La dernière leçon','Vallée de Kiri','La dette du père','Palais céleste','La citadelle noire','Le Maréchal','La nuit éternelle','Salle d’entraînement','Le siège']).concat(names.slice(14));
 const elements=t(['Bare hands','Fire','Water','Lightning','Wind','Light','Earth'],['Mains nues','Feu','Eau','Foudre','Vent','Lumière','Terre']);
 const goals=t(['','Follow the forest trail','Take the west passage','Jump the gap and climb the ledge','Turn all three dials upright','Follow the east tunnel','Turn the winch','Find Raiko in the north chamber','Reach the witch’s sanctuary','Jump toward the climbing marks','Jump to the left','Jump to the right','Hold jump and glide to the temple','Practise your combos','Reach the temple door'],['','Suis la piste dans la forêt','Prends le passage ouest','Saute et grimpe sur la corniche','Oriente les trois cadrans vers le haut','Suis le tunnel est','Tourne le treuil','Rejoins Raiko dans la salle nord','Rejoins le sanctuaire de la sorcière','Saute vers les prises','Saute à gauche','Saute à droite','Maintiens le saut et plane vers le temple','Travaille tes enchaînements','Rejoins la porte du temple']);
 const pages=t([
 'A panther carried you from the burning castle. Twelve years later, you can finally hear her voice. Follow her trail through the pass.',
 'The bear lets you through. Beyond the three dials, Raiko keeps watch at the entrance to the witch’s sanctuary.',
 'The witch gives you fire and a stone that turns back time. When the castle raid costs Rin her life, you break the stone. This time, seek Sōgen in the mountains.',
 '“Water, lightning, wind… You’ve learned to listen to them all. For your last lesson, Ember, you must face me.”',
 'From the mountain you spot the castle where your father fell. In a clearing below, Kage guards the road to Kiri.',
 '“Twenty years ago, you killed my father.”\n“I remember him. I followed orders. It was my duty.”\n“And today?”\n“Today, I’m ready to face you.”',
 'The Marshal vanishes behind a black barrier. Only Kōrin can teach you to strike with light.',
 'Rin holds the passage behind you. Three guards stand between you and the Marshal. Each is vulnerable to a different element.',
 'At the top of the spire, the Marshal is waiting. The stone beats in time with your heart.',
 'Light splits the black barrier. Beneath the Marshal’s armour, something opens its wings.',
 'Practise against Jade. Change elements, spar or remove your opponent from the pause menu.',
 'The castle has fallen. As Ember’s father, hold Aldren back while the panther carries your newborn son to safety.'
 ],[
 'Une panthère t’a sauvé du château en flammes. Douze ans plus tard, tu entends enfin sa voix. Suis sa piste dans la forêt.',
 'L’ours te laisse passer. Derrière les trois cadrans, Raiko garde l’entrée du sanctuaire de la sorcière.',
 'La sorcière te donne le feu et une pierre qui remonte le temps. Quand Rin meurt au château, tu brises la pierre. Cette fois, pars à la recherche de Sōgen.',
 '« L’eau, la foudre, le vent… Tu sais tous les écouter. Pour ta dernière leçon, Ember, tu devras m’affronter. »',
 'Depuis le sommet, tu aperçois le château où ton père est tombé. En contrebas, Kage veille sur la route de Kiri.',
 '« Il y a vingt ans, tu as tué mon père. »\n« Je me souviens de lui. Je n’ai fait qu’obéir aux ordres. C’était mon devoir. »\n« Et aujourd’hui ? »\n« Aujourd’hui, je suis prêt à t’affronter. »',
 'Le Maréchal disparaît derrière une barrière noire. Seul Kōrin peut t’apprendre à frapper avec la lumière.',
 'Rin protège tes arrières. Trois gardes te séparent du Maréchal. Chacun craint un élément différent.',
 'Au sommet de la tour, le Maréchal t’attend. La pierre bat au rythme de ton cœur.',
 'La lumière brise la barrière noire. Sous l’armure du Maréchal, une créature déploie ses ailes.',
 'Entraîne-toi face à Jade. Change d’élément, lance un duel ou retire ton adversaire dans le menu pause.',
 'Le château est tombé. Incarne le père d’Ember et retiens Aldren pendant que la panthère met ton fils à l’abri.'
 ]);
 return {t,names,places,elements,goals,pages};
}
