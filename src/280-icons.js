  // ---------- UI ----------
  // Pixel icons in the style of the game's item sprites: the game's own where it has one (GAME_PX), drawn ones for the
  // rest and for the tabs, which need one size and weight
  const PX = {
    emblem: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAADpKjMlERXy7+uxFRuTlaD8oqafDxr7bW+FFB37Bwqwsr3R09zBHCmCfoonFhcEd9PuAAAAAXRSTlMAQObYZgAAAT5JREFUeNqF0TFLHGEQxvHfvu5pcznFwirg5poUSbGgYGNhoaRJcY19KgOp8hGsAiEhhIC1foRFbESwSWGjIFhYKMcbSBfIGTkJsmbPYu/OkCZTDX/mmXmYh38qAW3QhQDT/dVer9drQ4oQjn53ObnOYi0J0wvw56wZ6wkLVUQjvxxKqm9lRHg2XjpZX3wVaxDaNaadkZJdHfdX0FweBBJhvpoYXCGZGfxqxZSbDvbje9xuSzxZKwutD15kSH6G0CgLLjgEWVBA3uioXQShoLW5ulbGIapgnXVDUKL6/nJvccfYuv5Mf6W5+RfwnN26SzXh+uzRLOSXqc4xbnKPC15XkvrBE0tv351CN/G0g6lzXz6j/JSygTD3Zm4DW6MrVS6OjNmBk69wR3CRwY8DUEj5eDcO9raSjIL1EO9/6h5jeVqLUtesGQAAAABJRU5ErkJggg==',
    dex: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAC3HSscEhv8sLviMTh4EBwFV7Z1dIDe3ev6VVsvIS0wm/f8foT37T3Gw9EVIE+J5RfrAAAAAXRSTlMAQObYZgAAATtJREFUeNplkLFKA0EURc+8nSwxVUCxECLrRrQNCIIgiOQHUohgqiVCCgu1TGd+wF5SBQULxeAnpNYsBItUEkasxCKxUVnJxmKzYaOvmeHMmzP3DfwpBYhDfwa6nY6b7FjJQ7oHQB80kg+NODcA7BkUUtzKVMoA48+DYwR37tRaMAAqU3cQMBnaeABqDAJYhXt7M35FA++3F2sPVIGvMxSry3fZ10p03LONgOwMKpAF+AEhfFncBzWcOiRbhcY4IfWOConBJFps3/fijvAcKAdcR8Bi/uQD24cR8GYPoysBh16UHh0pPL1tBwlp2Cf+RT3BzwHNyTZ11SVwQiNxjm8PuISlmWCBm2tCfeqABpD2AYWbHtQntLbbQmOtt2vk2mwM0YAiVQKeSrQK8GgQRt3p6CMDCsSJQWj4X7+2pVNkH5tR/AAAAABJRU5ErkJggg==',
    map: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAClYTSUzlUkFBPxtX1Cne42eTjem1bPLij96sFdNh702Kd0oYu1bD+wikmKTiaQA1QJAAAAAXRSTlMAQObYZgAAATxJREFUeNqdkb9LAnEYhx+/38sUCyJBQUVC2sI4+EYQFFxDQw2NBUFwEPgXBA4urW1W0BAEB0Hg0NAYGVxrcHXQEBn9AAevtUhM7rDhILSxz/a+vB94eR74T6QamGB+6cPrX8jkI17/jSonByv5hXzHA1Qm05Iv15Lca7qZ9lAlpVreSEOSG744vBuf2PIvJ4veU08jkLAG3wfF3fJi4lwDYqOOb6Oc0v7qLQJ4s9CQAWNkQQOMKXxZdFnJ7sVdIQ3At3FJGFBFABVsNuELaCNg1q9jWieEfYHbhqiFqWvLAAKADQ2AHUDgWFHTMmDbgDgICjFSdh0dCICIrFytVykDztBcrelGZCN1Cl2LqFl4rzVdQeHsiO6x49xYHTckBkoPYT83dCL99KaFM+jj4f6PoN5n+P5vZoJ/mf4BRZhdIj6IetQAAAAASUVORK5CYII=',
    ball: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAD8mZkvMDTvJyrx8fOWDBsWERS3ucRCQUglJCpcJi3JyM79/P0gICb3LCyeDhm0gt/qAAAAAXRSTlMAQObYZgAAASlJREFUeNqF0TFLXFEQBeBv7z6ucU3jP5BtAqkeCJayotv7C5LX5KXdLpAmlpbWVrcRW3+CWLsgpDakTFLc3WazsoIvxXtrIAScZpiZMzPncPgnem2qcQ4KiNUprBICVC0srtfih5xzznmvG6jz9nbOOee6A+Tb27bRVBTPFyyOX7+hEF89Gd8zxtkqBZS6GoLqZDFkATZjS2w9v+6Y3q/hftOLP/7u31S2AouxOsGwQnBxbHA06GT1BLGSPk5Sq/1QYOPz0nIg7JiOKGjmTh8MKT6hWE13sXF9BKYpcMWX+Qg8UfB4OZqExxnNHD3x3ffNM8sJ/bL5lQpYjsMOys6GuN8S3+VnElgNQZ9Z6mxoX2ienau/0S+9f9sC+Xow65dmN3f/8/bl+APun1vgbFcezgAAAABJRU5ErkJggg==',
    shiny: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAD97EM4Fwb9xwH8fQH8+8GDcSP9ogE0Fgb97pHBWQP98HBJLAjDrTMzFQf82CpHUU8OAAAAAXRSTlMAQObYZgAAASRJREFUeNp9kT1Lw1AUhp97zXARCYm/4BKcdEyHTFJRoZvVKdDF0clZEOGCVld/gThYcZDOCg7q6OQitOBwh3QSKgSFIKU4pJHEimd7D+fj/YA/yrUlMAOIufvqxGC5BOTvfQmy/jk54gISdVgjzjsvgMN+F0a7AFxbDahktdawygBvFiTZIl6k211o72xZHEhXngwfHsN1RFy8VXwx33T8qxwZlB9a3JPhjxZ3MzSQ2Jxpqtmb5RwudcFXDVphBAoQAOrg+S6glZqJONU/Bei4FnDA7S2tjSTQwWoE6rYJBIDP+ExLsofHIAhA+CR1jQDU6/Y7+CSxyY9mC3UPgRMXX8jG4BEZCh6QbPjOTdnkC4gqrh9PhXfUqOaSTgfV+y/wSn0DukRLBPDRozsAAAAASUVORK5CYII=',
    slots: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAACUDBb8894hDAv70D7clAvIJzJXUFfgzbPzZGj97Hx7AhC6DhS2GCfzwDH931jlcNIxAAAAAXRSTlMAQObYZgAAAVxJREFUeNplkb9LAnEYhx+/3ytJQqygwaDEXTg8p7AQojYxCJ2vBv+ApqbmpvYa4mhscq9AaqlBuqkh0MSKq4hOSi9B7my4O4r68MILz/uDz8sLfxQBQAPX/AFSrcJhQCSQtScsq3hjASBAjhSgoashUHsFpfXCrQxG5G7UazYeo4mk+wxIsuwfX8UHPfE2tOQIgfSKl1LVPhvSkKqKINo02/TdeNss4GgoALjwkZKomovC19z78ADK9EvdmktE3u2EZ+xtSNeMyE27HYDkQ/QaAfe2XbK7JbsbOgUMMII2AbETww9mfODofujGVjiig44BRt4HT2DAGiTqIIgxBRVIgNcABcar1NaHYwxpAgqDybPT7RplVl8BInIxdICTAYTrtdLznfRyJ91q+8ZEqqI7lYJTESn/L0tHwXFiNgNArjTy5a0AKIwupoOlCz4wc/k6gJI/Dwqa9jv90zfcw36p5q0TswAAAABJRU5ErkJggg==',
    morning: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAsEBP9gUD2XnT8z8P81hz8exT2XUAqDxIrEBMAAAAAAAAAAAAAAAAAAAAAAAAWqX1RAAAAAXRSTlMAQObYZgAAAHJJREFUeNplwaENwkAAAMBrS5MnmCIQnQOLYwIcs6DeNGkdgpB0BaZgBEZAIHB9haAkxeC446dAt7mS4wN5IBJkzRjLUbOQ7RF2WIW2LSs4bdeRwvyV3B9yh2lK72jGkKjkYUgMT7pl3fd9fczON3Dx5wu9DB2tTZwkLwAAAABJRU5ErkJggg==',
    day: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAA4EgD5iAH97in79+f8ygH97Wj1ewH8owH8uwEAAAAAAAAAAAAAAAAAAAAAAACtiUesAAAAAXRSTlMAQObYZgAAAHhJREFUeNo9w7EJAkEQQNE/Mxxs5qwaeCDYwp0VWI2Y2oEYC7ZiDVZgGYLCLiYOJmsiPngA2QH9RWWkISOGdIg/QpDZerI8o7BZcQHN82llm1310IAjlq4LLJ3Q8rzZ8ClV4TU0QOgD0ruq7Iq2+x5wescxgo4I/r7EyhyVPHIZfQAAAABJRU5ErkJggg==',
    night: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD96aYiHBL95x3bu3D6+Or4vwL9+rokHRP13yUAAAAAAAAAAAAAAAAAAAAAAADjmsodAAAAAXRSTlMAQObYZgAAAGtJREFUeNptzbsJwlAYgNHjT8BHd0VLwVdwCZtsoCvoIjddxhBcQ8QtbEQySFAL23zNKT96apq/5TFliHlaQ3z3w7cxVimzW4rCRRymokN9K7I6ZXE+iauHz+ZOVLMsGNgunqOW8Kombd/ZD+YrE0/nVa/HAAAAAElFTkSuQmCC',
    indoor: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAADFIzX858AkFBb8nKHbvY5zOCGo2fakVjPsOEoAAAAAAAAAAAAAAAAAAAAAAAAMNqNdAAAAAXRSTlMAQObYZgAAAHZJREFUeNo9wbEKAXEcAOCv3/+ymAxnvtSt/HWyK6vyCMpTeQjewWqQzqzuBcSsTjbfBykjMN+nLEjld/aGxWE0zkIqP1VPWG7b+kuRdpfXveoEbbmp5RTlYDg4jxV9+8TkGHrrlZvABEKikgWNriFcpyfNw98Pf+oZ7Hl0EEoAAAAASUVORK5CYII=',
    rain: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABopOsIGjMpVJhJesLy+v2i1fw2mfshc9B3wPwAAAAAAAAAAAAAAAAAAAAAAACmxhxuAAAAAXRSTlMAQObYZgAAAHRJREFUeNo9xTEKwkAURdE7749gpcEq5WcU0gpxCS4guBRXmsp6ekGHgBAIjFbxNAcgJUCgy9tBcFyYwEj24FxmcX1iYyBqoYfRLWRroX3F2n/LvpCN3DCXTwGQsyZHnAZ5d0OEw2aoDSDv7nIiNW93NfP3A9StHkfdRR5IAAAAAElFTkSuQmCC',
    storm: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAxPWj97AIODRx7i7dGVYX6twImLlWgrNT9+okAAAAAAAAAAAAAAAAAAAAAAAA2eUeLAAAAAXRSTlMAQObYZgAAAHpJREFUeNpNzEEKAQEYQOFv5tc0G4W9FGUtk6SsXMDC1sLKTVzACaycYy6gxhEslAMoErGYjbd5i1cPokAQu2d2E0yv+fkhNem23ulKxMy7XHzyJDrzEr2G9WHrdZQowAmxHwKz/qYeZi7LSoP2917VbTyqbQAp0fTPD8hvFrQqeb5+AAAAAElFTkSuQmCC',
    sun: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD8dwE5EwT93SfcBA798Lj8uAH7UgG+FANVHAMAAAAAAAAAAAAAAAAAAAAAAAD2YpvMAAAAAXRSTlMAQObYZgAAAHpJREFUeNplzS0KAlEUR/Ez//cW4Es2uSqYVIZJZjflCqyuxRW4A42C4MAFi8kPBMvAxSBYPOnXDoAMEMAX2dQwQsRzTBmQqBb36+v9ELFscjgVwzy/THsbaRJeb2WKlgQHT9zWdKcjoH4pK8gwS/XeXHD2bmfwN/31AfIkHr2Co4BHAAAAAElFTkSuQmCC',
    sand: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABBIA3suHCNVjDKjUT83KnwvXb89NOfaDbmrWQAAAAAAAAAAAAAAAAAAAAAAAA2S5RrAAAAAXRSTlMAQObYZgAAAHxJREFUeNpNxTEOAVEQgOF/3ttCOZvNRiXZpd3EGXABdDpX0jmOAyg0Si+iUjGvso2MQiS+5hMQxY0Iw/n0Th+ptxya3gJiqckTLWSZnheriFL62XgNAv7I6xYLDqtTq0SuozTObgXe3Y7xDbBQ2StAJZsZANS77/xG+fcB7AYk4P/EakAAAAAASUVORK5CYII=',
    snow: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABLrPgLFjaY2/zp+/wpXZZGn7tiuPyJ1vxNh68AAAAAAAAAAAAAAAAAAAAAAACjrWIKAAAAAXRSTlMAQObYZgAAAIJJREFUeNpNzTEOwVAcx/Gv37/0GYr3JiNd7I4gZnEKF3CJjuJE3SwSq602MbWRaELCM1h8LvAxIB82ICBfAwKLBhjCV7eIafF+tWF6FXVAowsi0cSvwGL37OMhbYy5XG8zKxPds8ez3SNiRdxtsU7qlsfsVINcUQgAjcPv+vQH/PkCc3wgMAVXowkAAAAASUVORK5CYII=',
    ash: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABhYGsdDg9XLCjpsYaFhI+FSTs4Ghi+vcacWUoAAAAAAAAAAAAAAAAAAAAAAACYUIPlAAAAAXRSTlMAQObYZgAAAGdJREFUeNo9xrENgkAUANDHP02oVHSB84LuYKLDGFqHcSRGoLNzBmqjaEHiq16Csh4llM5DEN3wzRKtd1+PODRNAbHfIpis5sQi5rht5pT6mqk47qbTXYjLSxBazsssfAZ6KpHx9PcDdt8R6wo7IsMAAAAASUVORK5CYII=',
    fog: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAADAwcgtLS2WmKTs7PR9f41gYma8vst7fYqQk6AAAAAAAAAAAAAAAAAAAAAAAAAYANmyAAAAAXRSTlMAQObYZgAAAFlJREFUeNpjYCAMGJmcjH+ve8DAwJIqsIfJ6AEDAyODEgPDvwcMDCyKSswGDH8OvGUWZvh27x6r8xlGBgYmBQaGewyMDAzqAQx72J4zMjAwqXOxvrpHhFUMAJHYE25yoXIvAAAAAElFTkSuQmCC',
    blizzard: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAB3ja8dIi/1+v1TY4PA3vsvNktugaTO4/lNXHoAAAAAAAAAAAAAAAAAAAAAAABazFVnAAAAAXRSTlMAQObYZgAAAIFJREFUeNpFwT0KwkAURtH7vhmiAWHSphuDBCsJgqWrEAuxcQluwzW5CTcg1gqiY+EPFmPpOQ7QMNzxQHvOIBivEAhtYLbF0+4oui+ihvW+F72cmySrMUbxVFSXuaFoAbs6cqo+5S2LZgGAkwaPQPly+Sl791OQlt3RLB9QE9GUvx9aLBvxGLcX9gAAAABJRU5ErkJggg==',
    breeze: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABStjoNKQ/m+q4tayeA0jy42fchVB8rhD+Ouu0AAAAAAAAAAAAAAAAAAAAAAACnP1stAAAAAXRSTlMAQObYZgAAAFdJREFUeNp9xbENggAUBcDjEbUmdFQ/JCa2rMIEjMAYlE7gJGxg3MER3EALa73m+KXy/axBptE9mEa7kHgT2sqreWZRhscqR9Kfbrgeum6DzJetIKX89QH4pwq3t+KmKgAAAABJRU5ErkJggg==',
    gale: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD9/f00OUy83vx5qupjh7fd7PyAsO632/sxNkgAAAAAAAAAAAAAAAAAAAAAAAAmoM5zAAAAAXRSTlMAQObYZgAAAH1JREFUeNplwTEKwjAYgNEvfwI2UpCI2LqoOYVn8QS6GQqCTq7d6tjDeBq3dmkUoSKILm6+Bz8aQPwoCsDiNkYDglcDDajh+/URoArXPQpkuksfFvDl0a4RpO+y5QpjT92smNwxuCS4grMCm2/qw9NQR9omJsI2vcx7F/jzBfi1G53a6VSDAAAAAElFTkSuQmCC',
    psyche: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAG1BMVEUAAAAlGTVmMKqwV+Xrlvru3//////+wVesaC0v6oPPAAAAAXRSTlMAQObYZgAAAHRJREFUeJwdjrERhDAMBE8d2IwDUus7sBhysPgK7AqY/xYcE6GyGXHRzgW3B4BiDABASXVzSr9edQPo21VkD6CjVTlLQOpN1n/JSFpFTgfxcAZ9FpXCAcRLbw6YWHfOvjwx59cxj3G9rnsM82Y2M/OKYvQfD84TFbAL3YTbAAAAAElFTkSuQmCC',
    time: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAADmjgUnFQ+s1PV2TCXAaAdeOyH4+/yzfDjkzWwAAAAAAAAAAAAAAAAAAAAAAAAYuGWtAAAAAXRSTlMAQObYZgAAAG5JREFUeNo9zTEOAUEUANA3f6dUyNYiSETrCHsZTuUkonEKKjs6layGZi0V7wIvscBFFpuWfckcGz2ZyUFQ+Tya8/Okor4N15egTMuUijRat53McH8XghinGcGSmqDfFiTmXX7fZbFq9LuSfvvfFw3pIOOV7CO2AAAAAElFTkSuQmCC',
    battle: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD9/f0ZFyK5wda3fkhDR1bhuUpPJR387aZmanoAAAAAAAAAAAAAAAAAAAAAAAD85+kDAAAAAXRSTlMAQObYZgAAAINJREFUeNo1zjEOwVAcx/Fvf68iBpV0MuljNPQKHMEF3MEZnM1sMEv7WolNNS8Sg6R/C58TfODHafkEVjOX2LxHyVj4CIVHQzSvaCHlvrYk35/FuyfaAUFtvgMBrYAUinzxAcextWYyfYhT39VsEWEThtcVp/KSxbLNNCqrMFS33X/BFz0ILFEiWs1YAAAAAElFTkSuQmCC',
    xp: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAppfwBG1RP0fsFX+b9/fyr9fwMbPNe2fwbmfsAAAAAAAAAAAAAAAAAAAAAAABBa/+AAAAAAXRSTlMAQObYZgAAAHRJREFUeNpjYEACTDBCXgHCYAoPgIq8E4IwVD+wMjAwMCsJBjJzGb3kZ/r/5aEC+7H3DCyPhXhXMzAwP2D6o32BgeGfDgMDA4uwsfEUBgZGBiZDtl//zzEwM2hwc/L/YfnAxMAQfe92AgMDAwOTAgODEpITAM1aGD4GilzZAAAAAElFTkSuQmCC',
    money: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAwEQD8wQHSbAH986bzoQKUSAD81yz953fyjAEAAAAAAAAAAAAAAAAAAAAAAAAfpXe4AAAAAXRSTlMAQObYZgAAAIdJREFUeNo9wT0OAVEYhtHnvYOIau6EmIb4qzXqCYUF3EQswApswVJsRENhEzImOoVkohIyH51zALwHIpTMUng5fGJFY4PD9Qs+QhoC1O+OABBwHAOsL0R6d9J0Oj5I4ZxZfqscp/lo8txRY6DcYkNa9fY0Ww/RXla2sK1QN7P8WgoU8y35+wGZwyMdKASjiQAAAABJRU5ErkJggg==',
    bag: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAACrXz4mDQl7Qiz72bVCHhPlox7AfU1oNy2bUzcAAAAAAAAAAAAAAAAAAAAAAADNITqPAAAAAXRSTlMAQObYZgAAAINJREFUeNo9wTEOAUEAhtFv/t3YUVnbKDSTiQMQrTOII6jUjuAIbuAYStkDSJQ66wQzopHJZOm8B+A9UICo6kgJDgyIoQ8hOsT0CvsG8QZOG4xGYG11F9hDqnGFOTJb3XI2+MXjtT5/So2b71MJsWsn236AYDmH1ImQL7HtMXig7/j7AemNIbcnuCJTAAAAAElFTkSuQmCC',
  };
  const GAME_PX = { egg: 'assets/items/mystery-egg.png', spark: 'assets/ui/sparkle.svg', mine: 'assets/ui/explorer-kit.png', mega: 'assets/ui/mega-symbol.png' };
  // The game's icons for a step's kind: its timeline's grass and Pokémon Center, and its icon set's other kinds
  const STEP_PX = { wild: 'assets/ui/tallgrass-icon.png', heal: 'assets/ui/pokecenter.png', item: 'assets/ui/calcium.png', static: 'assets/ui/shiny-charm.png', berry: 'assets/ui/berry-leppa.png', gift: 'assets/items/premier-ball.png' };
  const TABS = [['chapter', 'tabChapter', PX.map], ['queue', 'tabHunt', PX.ball], ['dex', 'tabDex', PX.dex], ['shiny', 'tabShiny', PX.shiny], ['slots', 'tabSlots', PX.slots], ['mine', 'tabMine', GAME_PX.mine], ['battle', 'tabBattle', PX.battle]];
  // Control icons, each drawn in 10 by 10 dots (a dot is one pixel beside text, two where the icon stands alone) and
  // filled in the text colour. Under a row of names their drawings stand side by side
  const DOTS = `
    x          plus       check      left       right      down
    .......... .......... .......... .......... .......... ..........
    .#......#. ....#..... .......... ......#... ...#...... ..........
    ..#....#.. ....#..... ........#. .....##... ...##..... ..........
    ...#..#... ....#..... .......##. ....##.... ....##.... .##....##.
    ....##.... .#######.. .#....##.. ...##..... .....##... ..##..##..
    ....##.... ....#..... .##..##... ...##..... .....##... ...####...
    ...#..#... ....#..... ..####.... ....##.... ....##.... ....##....
    ..#....#.. ....#..... ...##..... .....##... ...##..... ..........
    .#......#. .......... .......... ......#... ...#...... ..........
    .......... .......... .......... .......... .......... ..........

    play       pause      grip       reset      open       star
    .......... .......... ..##..##.. #...###... ......#### ....##....
    .##....... ..##..##.. ..##..##.. #.##...##. ........## ....##....
    .####..... ..##..##.. .......... ##......#. #####..#.# ...####...
    .######... ..##..##.. .......... ####.....# #.....#..# ##########
    .########. ..##..##.. ..##..##.. .........# #....#.... .########.
    .########. ..##..##.. ..##..##.. .........# #...#..... ..######..
    .######... ..##..##.. .......... #........# #.......#. ..######..
    .####..... ..##..##.. .......... .#......#. #.......#. .########.
    .##....... ..##..##.. ..##..##.. .##...##.. #.......#. .###..###.
    .......... .......... ..##..##.. ...###.... #########. .#......#.

    sliders    help       ball       medal      clear
    .......... ...####... ...####... ###....### ....##....
    .....###.. .##....##. .##....##. .###..###. .#..##..#.
    ########## .#..##..#. .#......#. ..######.. ..#....#..
    .....###.. #..#..#..# #...##...# ...####... ...####...
    .......... #.....#..# ####..#### ..#....#.. ##.####.##
    .......... #....#...# ####..#### .#..##..#. ##.####.##
    ..###..... #........# #...##...# .#..##..#. ...####...
    ########## .#...#..#. .#......#. .#..##..#. ..#....#..
    ..###..... .##....##. .##....##. ..#....#.. .#..##..#.
    .......... ...####... ...####... ...####... ....##....

    rank1      rank2      rank3      rank4      rank5
    ........## .....##.## ..##.##.## ##.##...## ...##...##
    ........## .....##.## ..##.##.## ##.##...## ...##...##
    ........## .....##.## ..##.##.## ##.##...## ...##...##
    ........## .....##.## ..##.##.## ##.##...## ...##...##
    ........## .....##.## ..##.##.## ##..##.##. ....##.##.
    ........## .....##.## ..##.##.## ##..##.##. ....##.##.
    ........## .....##.## ..##.##.## ##..##.##. ....##.##.
    ........## .....##.## ..##.##.## ##...###.. .....###..
    ........## .....##.## ..##.##.## ##....#... ......#...
    .......... .......... .......... .......... ..........`;
  // A drawing's rows as a path, a run of dots each; at: where its first row and column stand
  const dotPath = (rows, at = 0) => rows.map((r, y) => [...r.matchAll(/#+/g)].map((m) => `M${m.index + at} ${y + at}h${m[0].length}v1h-${m[0].length}z`).join('')).join('');
  // The ranks have the rim the game gives them, its text-shadow: these steps from each dot, in brown
  const RIM = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [0, 2]], line12 = Array.from({ length: 12 }, (_, i) => i - 1);
  const rimPath = (rows) => dotPath(line12.map((y) => line12.map((x) => (RIM.some(([a, b]) => rows[y - b]?.[x - a] === '#') ? '#' : '.')).join('')), -1);
  const SVG = {};
  for (const sheet of DOTS.trim().split('\n\n')) {
    const [names, ...lines] = sheet.trim().split('\n').map((r) => r.trim().split(/ +/));
    names.forEach((k, i) => { const rows = lines.map((r) => r[i]); SVG[k] = `${k.startsWith('rank') ? `<path fill="#5a3a06" d="${rimPath(rows)}"/>` : ''}<path d="${dotPath(rows)}"/>`; });
  }
  const ico = (k) => `<svg class="cc-ico" viewBox="-1 -1 12 12" shape-rendering="crispEdges" aria-hidden="true">${SVG[k]}</svg>`;
  // A pixel icon trimmed to its art and grown by whole steps into a box (see paint)
  const pxi = (src, box, cls = '', title = '') => `<img class="cc-px${cls ? ' ' + cls : ''}" data-spr="${esc(src)}" data-w="${box}" data-h="${box}" data-px="1" alt=""${title ? ` title="${esc(title)}"` : ''}>`;
  // One of a row of things in the middle of its place, its art as large as the others' whatever part of its picture it
  // fills. A drawing (.svg, the Link Cable's) names no size, so browsers cut a part out of it each at another scale, or
  // paint none of it: it shows whole, as the game has it, at the 32 px of an item's picture (the stylesheet)
  const evi = (src, box = 21) => `<span class="cc-ev"><img ${/\.svg$/.test(src) ? `src="${esc(src)}"` : `data-spr="${esc(src)}" data-w="${box}" data-h="${box}" data-even="1"`} alt=""></span>`;
  const spark = () => `<img class="cc-spark" src="${GAME_PX.spark}" alt="">`;
  // A shiny the save holds of a species, its own or its family's (any stage: one it evolves from or into): which, for a
  // title, and its plain mark
  const shinyHeldTip = (id) => { const held = shinyFamilyHeld(id), t = T(); return held == null ? '' : held === id ? t.shOwned : t.shOwnedFam(rawName(held)); };
  const shinyHeldMark = (id) => { const tip = shinyHeldTip(id); return tip ? `<span class="cc-shown" title="${esc(tip)}">${spark()}${T().shHave}</span>` : ''; };
  // Daytime and weather by the game's keys; a key without an icon keeps the game's own symbol, clear weather has a sun
  const condIcon = (k, name, glyph) => (PX[k] ? pxi(PX[k], 16, '', name) : `<span class="cc-glyph" title="${esc(name)}">${SVG[k] ? ico(k) : esc(glyph || '')}</span>`);
  const condIcons = (keys) => [...keys].map((k) => { const c = cond(k); return condIcon(k, c.name, c.icon); }).join('');
  // The same with each one's name after its icon
  const condNamed = (keys) => [...keys].map((k) => { const c = cond(k); return `<span class="cc-cond">${condIcon(k, c.name, c.icon)}${esc(c.name)}</span>`; }).join('');
  // A queue row's grip: dragged by pointer, moved by the arrow keys while focused (wireDrag)
  const gripBtn = (name, face = ico('grip')) => `<button type="button" class="cc-grip" aria-label="${esc(T().qMove(name))}">${face}</button>`;
  // A (?) button: its text is the language's help entry, or one passed in that depends on the state
  const helpBtn = (k, text = '') => `<button class="cc-help" type="button" data-help="${k}"${text ? ` data-text="${esc(text)}"` : ''} aria-label="${esc(T().aHelp)}">${ico('help')}</button>`;
  // A switch row: what it does (its tip on hover), lit while on; its click goes by data-act
  const tog = (act, on, label, tip = '', attrs = '') => `<button class="cc-tog${on ? ' cc-on' : ''}" type="button" data-act="${act}"${attrs} aria-pressed="${on}"${tip ? ` title="${esc(tip)}"` : ''}><span>${label}</span><span class="cc-switch"><i></i></span></button>`;
  // The button that adds what its row is about, the same everywhere: a + alone, and once added a ✓ in gold, which takes
  // it out again. Its words, what it adds to and that it is in there, are its tooltip; attrs says what a press does
  const addBtn = (attrs, on, add, added = T().dexIn) => `<button type="button" class="cc-radd cc-qadd${on ? ' cc-in' : ''}" ${attrs} aria-pressed="${on}" aria-label="${esc(add)}" title="${esc(on ? T().takeOut(added) : add)}">${ico(on ? 'check' : 'plus')}</button>`;
  // The one for the queue. Forms use the game's numeric form id; a Pokédex row can pass its already computed source.
  // Nothing to queue, no button.
  function queueBtn(id, source = dexSource(id, dexStatus(id) === 'owned')) {
    const add = source.add ?? (inQueue(id) ? id : null);
    return add == null ? '' : addBtn(`data-queue-row="${id}" data-queue-id="${add}"`, !!source.queued || inQueue(add), T().cardAdd);
  }
  // The Hunt tab's first card, with no title over its choice: off, replay this chapter (by one of three conditions) or
  // hunt the queue. While paused, the paused choice stays selected in amber, and pressing it resumes
  function autoCardHTML() {
    const t = T(), mode = autoMode(), paused = !mode && lastMode?.mode ? lastMode.mode : null, shown = mode || paused;
    const replay = replayModes.includes(shown), cls = `cc-seg cc-wide cc-mode${paused ? ' cc-paused' : ''}`;
    const tip = (k) => (k === 'steps' ? t.modeTips.steps(stepAt) : t.modeTips[k] || '');
    const b = (k, sel, title = '') => `<button type="button" data-mode="${k}" aria-pressed="${sel}"${sel ? ' class="cc-sel"' : ''}${title ? ` title="${esc(title)}"` : ''}>${esc(t.modes[k])}</button>`;
    const main = `<div class="${cls}" role="group" aria-label="${esc(t.autoLabel)}">${b('off', !shown)}${b('replay', replay)}${b('queue', shown === 'queue', tip('queue'))}</div>`;
    const step = shown === 'steps';
    const sub = replay ? `<div class="${cls}" role="group" aria-label="${esc(t.modes.replay)}">${b('chapter', shown === 'chapter', tip('chapter'))}${b('items', shown === 'items', tip('items'))}`
      + `<div class="cc-stepseg${step ? ' cc-sel' : ''}" role="button" tabindex="0" data-mode="steps" aria-pressed="${step}" title="${esc(tip('steps'))}"><span>${esc(t.modeStepA)}</span>`
      + `<input class="cc-stepin" type="number" min="1" max="99" inputmode="numeric" value="${stepAt}" data-stepat aria-label="${esc(t.stepNum)}"><span>${esc(t.modeStepB)}</span></div></div>` : '';
    return `<div class="cc-sec cc-autocard"><div class="cc-btviews">${main}${helpBtn('auto')}</div>${sub}</div>`;
  }
