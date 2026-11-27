# PAI einfach erklärt

**Was ist PAI?** Ein Trainingsassistent für Poker mit Spielgeld. Er arbeitet nur mit dem eigenen PokerTrainer und mit Computersimulationen – nie mit echten Pokerseiten oder echten Mitspielern.

**Was macht PAI während des Trainings?** Wenn du im PokerTrainer an der Reihe bist, schickt der Trainer PAI eine kurze Nachricht: deine eigenen Karten, die offenen Karten auf dem Tisch und was die anderen bisher getan haben – also genau das, was du selbst siehst. Die Karten der Gegner und die Tipps des eingebauten Trainer-Coaches bekommt PAI nicht. PAI rechnet daraus selbst aus, welche Aktion im Durchschnitt am meisten bringt, zeigt das an und sagt es auf Wunsch laut. Hast du schon gehandelt, bevor PAI fertig ist, wird die Empfehlung verworfen statt verspätet angezeigt.

**Wie rechnet PAI?** Für jede erlaubte Aktion (Fold, Check, Call, verschiedene Einsatzhöhen) spielt PAI die Hand viele hundert Mal mit möglichen Gegnerkarten durch. Welche Karten ein Gegner wahrscheinlich hat, schätzt PAI aus seinem Verhalten in dieser Hand. Heraus kommt für jede Aktion ein Durchschnittswert in Big Blinds. Das ist eine begründete Schätzung mit vereinfachten Annahmen, keine perfekte Strategie.

**Was ist das Gegnergedächtnis?** PAI merkt sich jeden Gegner des Trainers dauerhaft: wie oft er spielt, erhöht, aufgibt, blufft. Bei jeder neuen Begegnung wird das Profil fortgeschrieben. Beobachtete Zahlen und daraus abgeleitete Schätzungen werden getrennt geführt, und zu jeder Zahl steht, wie sicher sie ist.

**Passt sich PAI an Gegner an?** Ja, aber vorsichtig. Eine Anpassung wird nur übernommen, wenn sie auch bei vorsichtiger Auslegung der Daten besser ist. Eine einzelne auffällige Beobachtung reicht nie. Erst ab etwa 15 Beobachtungen zu einer Eigenschaft wird überhaupt angepasst.

**Was lerne ich daraus?** Nach jeder Entscheidung vergleicht PAI deine Wahl mit seiner Empfehlung und notiert, wie viel sie im Schnitt gekostet hätte. Daraus entsteht eine Liste deiner typischen Schwachstellen, zum Beispiel „River gegen Einsatz“.

**Woher weiß man, dass PAI etwas taugt?** Vor den entscheidenden Tests wurde schriftlich festgelegt, was als Erfolg zählt. Dann spielte PAI in der Simulation gegen Gegner, die während der Entwicklung nie benutzt wurden. Die Ergebnisse werden so berichtet, wie sie ausfielen – auch die nicht bestandenen Punkte. Das gilt nur für die Simulation: Über Spiel gegen Menschen sagt das nichts.

**Was ist mit Bilderkennung?** Es gibt ein getrenntes Forschungsmodul, das an künstlich erzeugten Bildern des eigenen Trainers misst, wie zuverlässig Karten erkannt würden. Es ist bewusst nicht mit dem Coach verbunden und liest keine Bildschirme.

**Wo liegen meine Daten?** Nur in deinem Browser. Du kannst sie jederzeit sichern, prüfen und löschen.
