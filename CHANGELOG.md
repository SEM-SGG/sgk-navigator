# Änderungen

Jede Version hat hier einen Abschnitt. Der oberste Abschnitt ist die aktuelle Version: Wird er auf `main` zusammengeführt, veröffentlicht der Workflow «Release» die Version. Ohne Abschnitt gibt es keine Release. Form der Überschrift: `## 2026.12.02 (2. Dezember 2026)`, darunter je Änderung eine Zeile `- `, verständlich für Nutzende. Ein Unterabschnitt `### Français` enthält auf Wunsch den französischen Text für die Download-Seite. Anleitung: [MAINTAINING.md](MAINTAINING.md#neue-version-veröffentlichen).

## 2026.12.31-7 (31. Dezember 2026)

- Modul Verhandlung, Projektdateien zusammenführen: Haben zwei Personen unabhängig voneinander je eine Konsultationsrunde angelegt, bleiben es zwei Runden, auch bei gleichem Titel. Bisher vermischte das Zusammenführen die Rückmeldungen und Entscheide in einer Runde; Frist, Grundlage und Versandliste der anderen Runde gingen verloren. Prüfe Runden, die du mit einer früheren Version zusammengeführt hast.
- Wird dieselbe Datei nochmals zusammengeführt oder der gemeinsame Stand zurückgegeben, entsteht keine zweite Kopie einer Runde.
- Projektdateien zusammenführen: Wählst du die Datei der anderen Person und die Stammdatei rasch nacheinander, bleiben beide geladen.

### Français

- Module Négociation, fusion de fichiers de projet : lorsque deux personnes ont créé chacune de leur côté un tour de consultation, les deux tours restent distincts, même s’ils portent le même titre. Jusqu’ici, la fusion mélangeait les réponses et les décisions dans un seul tour ; le délai, la base et la liste d’envoi de l’autre tour étaient perdus. Les tours fusionnés avec une version antérieure sont à vérifier.
- Fusionner à nouveau le même fichier ou reprendre l’état commun ne crée pas de copie d’un tour.
- Fusion de fichiers de projet : si le fichier de l’autre personne et le fichier de référence sont choisis rapidement l’un après l’autre, les deux restent chargés.

## 2026.12.31-6 (31. Dezember 2026)

- In «Lesen» ist der Wortlaut für Screenreader neu als Text ausgezeichnet. Bisher war der ganze Absatz eine Schaltfläche mit dem Namen «Chronologie anzeigen», der den Wortlaut überdeckte. Neu ist das Uhrsymbol rechts im Absatz die Schaltfläche; mit der Tabulatortaste steuerst du sie an, mit Enter öffnest du die Chronologie. Der Klick auf den Absatz funktioniert wie bisher.
- Die Tabulatortaste hält nicht mehr auf unsichtbaren Datei-Feldern in «Aktualisieren» und im Modul Verhandlung. Die Schaltflächen zur Dateiauswahl bleiben.
- In «Info» lässt sich die Tabelle der Akte auf schmalen Bildschirmen mit den Pfeiltasten verschieben.

### Français

- Dans « Lecture », le texte des dispositions est désormais déclaré comme texte pour les lecteurs d’écran. Jusqu’ici, tout le paragraphe était un bouton nommé « afficher la chronologie », qui masquait le texte. Désormais, le bouton est l’horloge à droite du paragraphe : l’atteindre avec la touche de tabulation, puis ouvrir la chronologie avec Entrée. Le clic sur le paragraphe fonctionne comme avant.
- La touche de tabulation ne s’arrête plus sur des champs de fichier invisibles dans « Mise à jour » et dans le module Négociation. Les boutons de choix de fichier restent.
- Dans « Info », le tableau des actes peut être déplacé avec les touches fléchées sur les écrans étroits.

## 2026.12.31-5 (31. Dezember 2026)

- Modul Verhandlung, Konsultation: Eine Word-Rückmeldung landet nicht mehr unbemerkt in der falschen Runde oder bei der falschen Stelle. Das konnte geschehen, wenn nach dem Zusammenführen zweier Dossiers eine Runde eine neue Nummer trug. Gehört die Datei zu einer anderen Runde, nennt das Tool diese Runde und liest die Datei erst nach deinem Entscheid ein. Hast du Dossiers mit Konsultationsrunden zusammengeführt, prüfe die danach eingelesenen Rückmeldungen.
- Neue Word-Dokumente tragen dafür eine eindeutige Kennung der Runde. Bereits verschickte Dokumente lassen sich weiterhin einlesen; das Tool vergleicht bei ihnen Titel, Frist, Stelle, Grundlage und Umfang. Stimmen alle diese Angaben in zwei Runden überein, kann es sie nicht unterscheiden.
- Konsultationsrunden mit gleichem Titel stehen in der Auswahl mit Nummer und Frist.

### Français

- Module Négociation, consultation : une réponse Word n’est plus classée à votre insu dans le mauvais tour ou sous le mauvais office. Cela pouvait se produire lorsqu’un tour avait reçu un nouveau numéro après la fusion de deux dossiers. Si le fichier appartient à un autre tour, l’outil indique ce tour et n’importe le fichier qu’après votre décision. Si vous avez fusionné des dossiers contenant des tours de consultation, vérifiez les réponses importées depuis.
- Les nouveaux documents Word portent à cet effet un identifiant unique du tour. Les documents déjà envoyés peuvent toujours être importés ; l’outil compare alors le titre, le délai, l’office, la base et l’étendue. Si toutes ces indications sont identiques dans deux tours, il ne peut pas les distinguer.
- Les tours de consultation portant le même titre sont affichés avec leur numéro et leur délai dans la liste de choix.

## 2026.12.31-4 (31. Dezember 2026)

- Modul Verhandlung: Eine angefangene Position bleibt erhalten, wenn du den Reiter, die Zeile oder die Ansicht wechselst. Sie kommt erst mit «Position speichern» ins Dossier; «Verwerfen» löscht sie.
- Modul Verhandlung: Ändert sich die gespeicherte Position, während dein Entwurf offen ist, zum Beispiel durch «Rückgängig» oder die Massenbearbeitung, bleibt der Entwurf stehen und ein Hinweis zeigt den neuen gespeicherten Stand.
- Modul Verhandlung: Ein angefangener Import bleibt mit allen Zuordnungen erhalten, wenn du zwischendurch in die Synopse wechselst. Ändert sich das Dossier in dieser Zeit, wird der Abgleich neu berechnet.
- Modul Verhandlung: Dasselbe gilt für angefangene Eingaben im Bereich «Bearbeiten» (Zeile und Zelle) und unter «Fassung manuell anlegen». Beide haben neu eine Schaltfläche «Verwerfen».
- Vor dem Schliessen des Fensters fragt der Browser nach, wenn noch eine dieser Eingaben oder ein Import offen ist.

### Français

- Module Négociation : une position commencée est conservée lors d’un changement d’onglet, de ligne ou de vue. Elle n’entre dans le dossier qu’avec « Enregistrer la position » ; « Rejeter » la supprime.
- Module Négociation : si la position enregistrée change pendant la saisie, par exemple avec « Annuler » ou une modification groupée, la saisie est conservée et un avertissement affiche le nouvel état enregistré.
- Module Négociation : un import commencé est conservé avec toutes ses attributions lors d’un passage à la synopse. Si le dossier change entre-temps, le rapprochement est recalculé.
- Module Négociation : il en va de même pour les saisies commencées sous « Modifier » (ligne et cellule) et « Créer une version manuellement ». Les deux disposent désormais d’un bouton « Rejeter ».
- Avant la fermeture de la fenêtre, le navigateur demande confirmation si l’une de ces saisies ou un import est encore en cours.

## 2026.12.31-3 (31. Dezember 2026)

- Der Sammelkorb zeigt nach dem erneuten Öffnen des Navigators immer die gespeicherten Karten. Bisher erschien er zeitweise leer, bis du eine weitere Karte abgelegt hast; die Karten selbst waren nicht verloren.

### Français

- Après la réouverture du Navigator, le panier affiche toujours les cartes enregistrées. Jusqu’ici, il apparaissait parfois vide jusqu’à l’ajout d’une nouvelle carte ; les cartes elles-mêmes n’étaient pas perdues.

## 2026.12.31-2 (31. Dezember 2026)

- Modul Verhandlung: Zwei offene Fenster überschreiben sich nicht mehr gegenseitig. Hat ein anderes Fenster dasselbe Dossier inzwischen geändert oder gelöscht, zeigt der Navigator «Nicht gespeichert» und lässt dir die Wahl: beide Stände zusammenführen oder den gespeicherten Stand neu laden. Neu angelegte Dossiers aus allen Fenstern bleiben in der Liste.
- Sammelkorb und hochgeladene Fassungen: Karten und Fassungen aus mehreren Fenstern bleiben erhalten. Fassungen aus einer importierten Projektdatei bleiben auch nach dem Neustart gespeichert.
- Beim Schliessen fragt der Browser nach, solange Änderungen an einem Dossier noch nicht gespeichert sind.

### Français

- Module Négociation : deux fenêtres ouvertes ne s’écrasent plus mutuellement. Si une autre fenêtre a modifié ou supprimé le même dossier entre-temps, le Navigator affiche « Non enregistré » et propose de fusionner les deux états ou de recharger l’état enregistré. Les nouveaux dossiers de toutes les fenêtres restent dans la liste.
- Panier et versions importées : les fiches et les versions de plusieurs fenêtres sont conservées. Les versions reprises d’un fichier de projet restent enregistrées après un redémarrage.
- À la fermeture, le navigateur demande une confirmation tant que des modifications d’un dossier ne sont pas enregistrées.

## 2026.12.31 (31. Dezember 2026)

- Modul Verhandlung, Konsultation: Die Antwort an eine Stelle bleibt bei ihrer Bemerkung. Bisher konnte sie mit gesetztem Filter, zum Beispiel «unbearbeitet», im Feld der nächsten Bemerkung erscheinen und dort gespeichert werden. Prüfe Antworten, die du mit einem Filter erfasst hast.
- Die Antwort eines Sammelentscheids steht sofort in allen gewählten Bemerkungen und wird beim Durchgehen der Felder nicht mehr mit dem alten Text überschrieben.
- Beim Wechsel der Konsultationsrunde beginnen die Auswahl der Bemerkungen und die Liste der noch nicht zugeordneten Rückmeldungen neu.
- Nach dem Löschen einer Konsultationsrunde lässt sich wieder eine neue anlegen. Jede Runde erhält eine eigene Nummer, die auch nach dem Löschen nicht wieder vergeben wird. Gelingt das Anlegen nicht, erscheint eine Meldung.

### Français

- Module Négociation, consultation : la réponse à un office reste attachée à sa remarque. Jusqu’ici, avec un filtre actif, par exemple « non traitées », elle pouvait apparaître dans le champ de la remarque suivante et y être enregistrée. Les réponses saisies avec un filtre sont à vérifier.
- La réponse d’une décision groupée apparaît immédiatement dans toutes les remarques sélectionnées et n’est plus remplacée par l’ancien texte lorsque l’on parcourt les champs.
- Lors du changement de tour de consultation, la sélection des remarques et la liste des réponses non encore attribuées sont remises à zéro.
- Après la suppression d’un tour de consultation, il est de nouveau possible d’en créer un. Chaque tour reçoit son propre numéro, qui n’est pas réattribué après une suppression. Si la création échoue, un message s’affiche.

## 2026.12.30 (30. Dezember 2026)

- Der Export als Bild-PDF ist nochmals deutlich schneller: Der Vergleich eines ganzen Artikels über 20 Seiten braucht statt rund 10 noch rund 2 Sekunden. Die Bilder bleiben Pixel für Pixel gleich, die Datei wird 10 bis 25 Prozent grösser.
- Modul Verhandlung: Bild-PDF mit mehreren Seiten zeigen wieder die ganze Karte. In der Version 2026.12.29 wiederholte jede weitere Seite den Anfang der Karte, der Rest fehlte. Erstelle solche PDF neu.

### Français

- L’export en PDF image est encore nettement plus rapide : la comparaison d’un article entier sur 20 pages prend environ 2 secondes au lieu de 10. Les images restent identiques au pixel près, le fichier est de 10 à 25 % plus volumineux.
- Module Négociation : les PDF image de plusieurs pages montrent à nouveau la fiche entière. Dans la version 2026.12.29, chaque page suivante répétait le début de la fiche et le reste manquait. Ces PDF sont à recréer.

## 2026.12.29 (29. Dezember 2026)

- Sicherheit: Eine manipulierte Dossier- oder Projektdatei kann im Navigator keinen Programmcode mehr ausführen. Öffne Dateien anderer Personen erst mit dieser Version.
- Der PDF-Export langer Vergleiche und Chronologien ist rund dreimal so schnell. Der Inhalt der PDF bleibt gleich.
- Die Suche übernimmt eine Eingabe auch dann, wenn du unmittelbar nach Enter weitertippst.

### Français

- Sécurité : un fichier de dossier ou de projet manipulé ne peut plus exécuter de code dans le Navigator. N’ouvrir les fichiers d’autres personnes qu’avec cette version.
- L’export PDF des longues comparaisons et chronologies est environ trois fois plus rapide. Le contenu du PDF reste identique.
- La recherche conserve aussi le texte saisi immédiatement après Entrée.

## 2026.12.27 (27. Dezember 2026)

- Der Navigator lässt sich online lesen, ohne Download und auch auf dem Telefon: Schaltfläche «Online lesen» auf der Download-Seite. Eigene Fassungen, weitere Rechtsakte und das Modul Verhandlung gibt es nur in der Datei zum Herunterladen.
- «Link kopieren» gibt eine Bestimmung oder einen Vergleich weiter: Ein Klick öffnet dieselbe Stelle im selben Stand in der Online-Leseversion. «Zitat kopieren» kopiert den Wortlaut mit Fundstelle und Stand.
- Die Suche versteht Fundstellen wie «Art. 6 Abs. 1 Bst. b» oder «6(1)(b)», findet andere Wortformen und mehrere Wörter in derselben Bestimmung und zeigt auch Treffer in den anderen Rechtsakten. «Art. 14 EES-VO» führt direkt dorthin.
- Auf dem Telefon steht der Wortlaut auf dem ersten Bildschirm: Stand, Sprache und Darstellung sind unter «Ansicht» eingeklappt, die Chronologie öffnet sich unterhalb des Texts.
- Die deutsche Oberfläche spricht dich überall mit «du» an.

### Français

- Le Navigator peut se lire en ligne, sans téléchargement et aussi sur le téléphone : bouton « Lire en ligne » sur la page de téléchargement. Les versions importées, d’autres actes et le module Négociation existent uniquement dans le fichier à télécharger.
- « Copier le lien » transmet une disposition ou une comparaison : un clic ouvre le même passage, dans le même état, dans la version de lecture en ligne. « Copier la citation » copie le libellé avec la référence et l’état.
- La recherche comprend des références comme « art. 6, par. 1, point b) » ou « 6(1)(b) », trouve les autres formes des mots et plusieurs mots dans la même disposition, et affiche aussi les résultats dans les autres actes.
- Sur le téléphone, le libellé apparaît dès le premier écran : l’état, la langue et l’affichage sont repliés sous « Affichage », et la chronologie s’ouvre au-dessous du texte.

## 2026.12.24 (24. Dezember 2026)

- Persönliche Bibliothek: Der Hinweis «Bilder im Original auf EUR-Lex prüfen» erscheint jetzt auch, wenn eine Datei Bilder nur verlinkt oder in Tabellen enthält. Für bereits eingelesene Rechtsakte liest du die Dateien oder das ZIP-Paket einmal erneut ein.

### Français

- Bibliothèque personnelle : l’avis invitant à vérifier les images dans l’original sur EUR-Lex s’affiche désormais aussi lorsqu’un fichier contient des images seulement liées ou placées dans des tableaux. Pour les actes déjà importés, réimportez une fois les fichiers ou le paquet ZIP.

## 2026.12.23-2 (23. Dezember 2026)

- Über «Rechtsakt hinzufügen» kannst du weitere EU-Verordnungen suchen und als EUR-Lex-Dateien oder als ZIP-Paket in deine persönliche Bibliothek aufnehmen.
- Du kannst Fassungen vergleichen, Sprachen ergänzen und einzelne Erlasspakete weitergeben. Eine Projektdatei sichert die ganze Bibliothek.
- Der Navigator prüft den eingelesenen Wortlaut und weist auf fehlende Sprachen und Bilder hin. Artikel in Anhängen bleiben dem Anhang zugeordnet.

### Français

- « Ajouter un acte » permet de rechercher d’autres règlements de l’UE et de les importer dans la bibliothèque personnelle depuis des fichiers EUR-Lex ou un paquet ZIP.
- Vous pouvez comparer les versions, ajouter des langues et partager un paquet par acte. Le fichier de projet sauvegarde toute la bibliothèque.
- Le navigateur vérifie le texte importé et signale les langues manquantes et les images. Les articles figurant dans les annexes restent rattachés à leur annexe.

## 2026.12.23 (23. Dezember 2026)

- Anleitung, Abschnitt «Legende der Kennzeichnungen»: Lange Angaben zur Anwendbarkeit, zum Beispiel «beschlossen, anwendbar ab 30. September 2027», ragen nicht mehr über ihre Spalte hinaus, sondern brechen auf zwei Zeilen um.

### Français

- Mode d’emploi, section « Légende des marques » : les mentions longues sur l’applicabilité, p. ex. « adopté, applicable à partir du 1er décembre 2027 », ne dépassent plus de leur colonne, mais passent à la ligne.

## 2026.11.28 (28. November 2026)

- Der SGK-Navigator, die Download-Seite und die Produktdokumentation zeigen im Browser-Tab ein eigenes Symbol: ein blaues Quadrat mit «SGK».

### Français

- Le SGK-Navigator, la page de téléchargement et la documentation du produit affichent leur propre icône dans l’onglet du navigateur : un carré bleu portant « SGK ».

## 2026.11.24-2 (24. November 2026)

- Der Navigator ist in Erprobung: In der Kopfzeile steht rechts neben dem Produktnamen das Etikett «BETA».
- Rechts daneben öffnet ein Käfersymbol («Fehler melden oder Änderung vorschlagen») die Auswahl für neue Issues auf GitHub in einem neuen Tab. Neu gibt es dort neben «Fehler melden» das Formular «Wunsch oder Änderungsvorschlag». Meldungen auf GitHub sind öffentlich; ohne GitHub-Konto weiterhin an sektion-grenze@sem.admin.ch.
- In schmalen Fenstern (unter 480 px) zeigt der Sammelkorb in der Kopfzeile nur noch sein Symbol.

### Français

- Le SGK-Navigator est en phase d’essai : l’en-tête affiche l’étiquette « BÊTA » à droite du nom du produit.
- À sa droite, un symbole d’insecte (« Signaler une erreur ou proposer une modification ») ouvre dans un nouvel onglet la page de choix des issues sur GitHub, qui propose désormais aussi un formulaire pour les souhaits et propositions de modification. Les signalements sur GitHub sont publics ; sans compte GitHub, toujours à sektion-grenze@sem.admin.ch.
- Dans les fenêtres étroites (moins de 480 px), le panier de l’en-tête n’affiche plus que son symbole.

## 2026.11.24 (24. November 2026)

- Die Produktdokumentation liegt auf der Download-Seite unter `dokumentation.html`. Die Ansicht «Info» verlinkt sie und nennt die Adresse sektion-grenze@sem.admin.ch für Rückmeldungen ohne GitHub-Konto.
- «Aktualisieren» führt Akte und Vorschläge, welche die Pflegenden zur Kenntnis genommen haben, als «zur Kenntnis genommen» und zählt sie nicht mehr als neu.
- Pflege: Der Workflow «Fassungen» baut neue konsolidierte Fassungen selbst ein und eröffnet dazu einen Pull Request mit Befund, geänderten Bestimmungen, Prüfberichten und Tests. Nach dem Zusammenführen veröffentlicht der Workflow «Release» die neue Version von selbst. Arbeitsanleitung für Agenten in `AGENTS.md`.

### Français

- La documentation du produit se trouve sur la page de téléchargement (`dokumentation.html`). La vue « Info » y renvoie et indique l’adresse sektion-grenze@sem.admin.ch pour les retours sans compte GitHub.
- « Mise à jour » signale comme « noté » les actes et propositions dont l’équipe de maintenance a pris connaissance et ne les compte plus comme nouveaux.

## 2026.11.18 (18. November 2026)

- Erste Veröffentlichung im Repository `SEM-SGG/sgk-navigator`: Schengener Grenzkodex, EES-, ETIAS-, VIS- und Interoperabilitäts-Verordnung mit Datenstand 12. Oktober 2025 (SGK) bzw. 12. Juni 2026 (übrige), Modul Verhandlung, Download-Seite und Hinweis auf neue Versionen.
