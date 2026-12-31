"""Original test patterns. Regenerate with PyGuitarPro 0.11."""
from pathlib import Path
import guitarpro
from guitarpro.models import (Song, Track, Beat, BeatStatus, Note, NoteType,
                              Duration, Tuplet, MixTableChange, MixTableItem)

song = Song(title="Two strings", tempo=80)
lead = song.tracks[0]
lead.name = "Lead"
lead.offset = 2
lead.strings[-1].value = 38
second = Track(song, number=2, name="Open")
song.tracks.append(second)
song.newMeasure()
song.newMeasure()
song.measureHeaders[1].isRepeatOpen = True
song.measureHeaders[2].repeatClose = 1

def beat(track, bar, string, fret=0, length=4, dotted=False, voice=0, tie=False):
    v = track.measures[bar].voices[voice]
    b = Beat(v, duration=Duration(length, dotted),
             status=BeatStatus.normal if string else BeatStatus.rest)
    if string:
        b.notes.append(Note(b, string=string, value=fret,
                            type=NoteType.tie if tie else NoteType.normal))
    v.beats.append(b)
    return b

beat(lead, 0, 1, length=8)
beat(lead, 1, 6, 3, dotted=True)
beat(lead, 1, 6, 3, length=8, tie=True)
beat(lead, 1, 0, length=2)
beat(lead, 1, 2, 1, voice=1)
beat(lead, 1, 0, voice=1)
beat(lead, 1, 0, length=2, voice=1)
for _ in range(3):
    beat(lead, 2, 3, length=8).duration.tuplet = Tuplet(3, 2)
beat(lead, 2, 4).effect.mixTableChange = MixTableChange(tempo=MixTableItem(120))
beat(lead, 2, 5, length=2).notes[0].effect.palmMute = True
beat(second, 0, 6, length=8)
beat(second, 1, 1, length=1)
beat(second, 2, 2, length=1)
guitarpro.write(song, str(Path(__file__).with_name('study.gp5')), version=(5, 1, 0))

song.measureHeaders[2].repeatAlternative = 1
guitarpro.write(song, str(Path(__file__).with_name('ending.gp5')), version=(5, 0, 0))
