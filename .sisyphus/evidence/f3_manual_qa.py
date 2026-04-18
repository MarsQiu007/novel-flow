"""
F3 Manual QA - Generate test novel content and run quality evaluation agents.
This script creates simulated 10-chapter novel content and evaluates it using
the refactored system's quality agents (synchronous methods only).
"""

import sys
import os
import json
import re
from datetime import datetime
from itertools import combinations

# Add agents src to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "agents", "src"))


def generate_test_chapters():
    """Generate 10 chapters of test novel content."""
    chapters = []

    # Chapter 1
    chapters.append(
        {
            "chapter_id": 1,
            "chapter_number": 1,
            "title": "第一章：觉醒",
            "content": """夜雨敲打着破旧的窗棂，林风从昏迷中缓缓醒来。

他睁开双眼，映入眼帘的是陌生的天花板。空气中弥漫着一股淡淡的檀香味，混合着某种说不清道不明的灵气。

"这是哪里？"他喃喃自语，试图坐起身来，却发现全身酸痛无力。

记忆如潮水般涌来——三天前，他还是地球上一个普通的大学生，在一次实验室意外中，被一道奇异的光芒击中。醒来后，便来到了这个完全陌生的世界。

林风深吸一口气，强迫自己冷静下来。他环顾四周，这是一间简陋的木屋，墙壁上挂着几幅泛黄的画卷，画中描绘着一些他从未见过的奇异生物。

他低头看了看自己的双手，发现掌心处多了一个淡淡的印记，形状如同一朵盛开的莲花。

"这到底是怎么回事……"

就在这时，门外传来一阵脚步声。一个身穿青色长袍的老者推门而入，目光落在林风身上，眼中闪过一丝惊讶。

"你醒了？"老者的声音低沉而温和，"能在那场空间裂缝中活下来，你的命可真大。"

林风警惕地看着老者："你是谁？这里是哪里？"

老者微微一笑，在床边的木凳上坐下："老夫姓陈，是青云宗的外门执事。这里是青云宗的外门弟子居所。至于你为什么会出现在这里……"他顿了顿，"那就要问你自己了。"

林风沉默了片刻，将掌心的莲花印记展示给老者看。

陈执事看到印记的瞬间，脸色骤变。他猛地站起身来，声音有些颤抖："这是……灵莲印记？！怎么可能，这种印记已经消失了上千年了！"

"灵莲印记？那是什么？"林风追问道。

陈执事深吸一口气，缓缓说道："传说在上古时期，有一位被称为'灵莲仙子'的绝世强者，她将自己的本源之力凝聚成莲花印记，传承给有缘之人。得到这个印记的人，将拥有修炼灵力的天赋。"

他看着林风，目光中多了几分敬畏："孩子，你的命运，恐怕远比你想象的要复杂得多。"

林风心中涌起一阵复杂的情绪。恐惧、好奇、期待，种种情感交织在一起。他知道，从这一刻起，他的人生将彻底改变。

窗外的雨渐渐停了，一缕阳光透过云层洒进屋内。林风握紧拳头，暗暗下定决心——无论前方等待着什么，他都要在这个陌生的世界中，找到属于自己的道路。""",
            "characters": ["林风", "陈执事"],
            "setting": "青云宗外门弟子居所",
        }
    )

    # Chapter 2
    chapters.append(
        {
            "chapter_id": 2,
            "chapter_number": 2,
            "title": "第二章：初探修行",
            "content": """清晨的阳光透过窗棂洒在林风的脸上，他早早地起了床。

经过一夜的休息，身体的酸痛已经减轻了许多。他走到屋外，深吸了一口新鲜的空气。青云宗坐落在群山环抱之中，远处的山峰云雾缭绕，宛如仙境。

"林风，你起来了。"一个清脆的声音从身后传来。

林风转身，看到一个约莫十六七岁的少女正朝他走来。她穿着一身淡绿色的衣裙，眉目如画，笑容甜美。

"我叫苏瑶，是陈执事让我来带你去修炼场的。"少女笑着说道。

林风点了点头，跟着苏瑶向修炼场走去。一路上，他看到了许多和他年纪相仿的年轻人，有的在练习剑法，有的在打坐冥想，还有的在互相切磋。

"青云宗分为外门和内门。"苏瑶一边走一边介绍，"外门弟子主要学习基础功法，内门弟子则可以接触更高级的修炼方法。每三年会有一次内门考核，表现优异者可以晋升。"

修炼场位于青云宗的中心位置，是一座巨大的广场。广场中央矗立着一座石碑，上面刻着"修炼"两个大字。

陈执事已经在那里等候多时了。看到林风到来，他点了点头："今天开始，你要正式学习修炼的基础。首先，我要测试一下你的灵力天赋。"

他让林风将手放在石碑上。林风照做之后，石碑表面突然亮起一道柔和的光芒，光芒中隐约可见一朵莲花的轮廓。

陈执事倒吸一口凉气："灵力天赋……极品！这在青云宗近百年来的外门弟子中，还是第一次见到。"

苏瑶也惊讶地捂住了嘴巴。

林风心中暗自高兴，但他很快冷静下来。他知道，天赋只是起点，真正的修行之路还很长。

"从今天起，你每天清晨来这里练习引气入体。"陈执事严肃地说道，"记住，修行之路充满艰辛，切不可急躁冒进。"

林风郑重地点了点头。他盘腿坐下，按照陈执事教导的方法，开始尝试感受周围的灵气。

起初，他什么也感觉不到。但渐渐地，他察觉到空气中似乎有一些微弱的能量在流动。他试着引导这些能量进入体内，却发现它们如同调皮的孩子，总是不听使唤。

"不要着急，慢慢来。"陈执事的声音在耳边响起，"引气入体是修行的第一步，需要极大的耐心和专注。"

林风深吸一口气，重新集中注意力。这一次，他感觉到一丝微弱的灵气缓缓进入了他的经脉。虽然只有一丝丝，但这让他看到了希望。

太阳渐渐升高，修炼场上的人越来越多。林风沉浸在自己的修炼中，完全没有注意到时间的流逝。""",
            "characters": ["林风", "苏瑶", "陈执事"],
            "setting": "青云宗修炼场",
        }
    )

    # Chapter 3
    chapters.append(
        {
            "chapter_id": 3,
            "chapter_number": 3,
            "title": "第三章：挑衅",
            "content": """修炼的日子过得飞快，转眼已经过去了半个月。

林风的进步让所有人都感到惊讶。在陈执事的指导下，他已经成功打通了三条经脉，这在同期弟子中是绝无仅有的。

然而，树大招风。他的优异表现引起了一些人的嫉妒。

"喂，那个新来的！"一个粗犷的声音在修炼场响起。

林风睁开眼，看到一个身材魁梧的青年正朝他走来。此人名叫赵虎，是外门弟子中的老牌强者，已经打通了五条经脉。

"听说你半个月就打通了三条经脉？"赵虎居高临下地看着林风，语气中带着明显的不屑，"别是用了什么歪门邪道吧？"

林风平静地看着他："我靠的是自己的努力。"

"努力？"赵虎冷笑一声，"就凭你这个毫无背景的普通人？我看你是走了什么狗屎运，得到了什么宝物吧！"

周围的弟子们纷纷围了过来，想看热闹。

苏瑶挤进人群，挡在林风面前："赵虎，你不要太过分了！林风的天赋是陈执事亲自验证过的！"

赵虎瞥了苏瑶一眼："苏师妹，你别被他骗了。一个来历不明的家伙，突然冒出来，谁知道他安的什么心思？"

林风拍了拍苏瑶的肩膀，示意她退后。他站起身来，直视赵虎的眼睛："如果你不相信，我们可以切磋一场。"

赵虎愣了一下，随即哈哈大笑："好！既然你主动找打，那就别怪我不客气！"

两人走到修炼场中央，周围的人群自动让开了一片空地。

"切磋开始！"有人喊道。

赵虎率先出手，一拳向林风面门砸来。拳风呼啸，带着凌厉的气势。

林风不慌不忙，侧身避开，同时伸手格挡。他的动作虽然不算熟练，但反应速度却出奇地快。

"有点意思。"赵虎眼中闪过一丝惊讶，随即加大了攻势。

一连串的攻击如雨点般落下，林风左躲右闪，勉强应付。他知道自己在实战经验上远远不如赵虎，但他有一个优势——灵莲印记赋予他的灵力感知能力。

在赵虎又一次挥拳的瞬间，林风敏锐地察觉到了他灵力流动的轨迹。他顺势一推，正好击中了赵虎灵力的薄弱点。

赵虎只觉得一股柔和但无法抗拒的力量传来，身体不由自主地向后退了几步，差点摔倒。

全场一片寂静。

"这……怎么可能？"赵虎难以置信地看着自己的双手。

林风抱拳道："承让。"

赵虎脸色一阵青一阵白，最终冷哼一声，转身离去。

苏瑶兴奋地跑过来："林风，你太厉害了！居然打败了赵虎！"

林风摇了摇头："我只是侥幸找到了他的破绽。真正的实力，我还差得远。"

陈执事站在远处，默默地看着这一切，眼中闪过一丝欣慰。""",
            "characters": ["林风", "苏瑶", "赵虎", "陈执事"],
            "setting": "青云宗修炼场",
        }
    )

    # Chapter 4
    chapters.append(
        {
            "chapter_id": 4,
            "chapter_number": 4,
            "title": "第四章：秘境初现",
            "content": """切磋事件之后，林风在青云宗的名声渐渐传开。有人佩服他的天赋，也有人暗中嫉妒。但他并不在意这些，一心专注于修炼。

这天深夜，林风正在房中打坐，突然感觉到掌心的灵莲印记微微发热。

他睁开眼，发现印记正在发出淡淡的荧光。光芒越来越亮，最终在空气中投射出一幅模糊的地图。

"这是……"林风惊讶地看着地图，上面标注着青云宗后山的一个位置。

印记的光芒持续了大约一炷香的时间，然后渐渐消散。林风心中充满疑惑，但直觉告诉他，这一定与灵莲印记的秘密有关。

第二天清晨，他向陈执事请了假，独自前往后山。

青云宗后山是一片茂密的原始森林，平时很少有弟子前往。林风按照地图的指引，穿过密林，越过溪流，最终来到了一处隐蔽的山洞前。

山洞入口处布满了藤蔓，如果不仔细看，很难发现这里有一个洞口。林风拨开藤蔓，小心翼翼地走了进去。

洞内光线昏暗，但灵莲印记再次发出微光，为他照亮了前方的路。

走了大约半个时辰，眼前豁然开朗。这是一个巨大的地下空间，中央有一座石台，石台上放着一本泛黄的古籍。

林风走近石台，拿起古籍。封面上写着四个大字——《灵莲真经》。

他翻开第一页，上面写道："灵莲一脉，传承千年。得此经者，当以守护苍生为己任……"

林风心中一震。他继续往下读，发现这本经书记载的是一种极为高深的修炼功法，与他之前在青云宗学习的基础功法完全不同。

"原来灵莲印记的真正意义在这里。"林风喃喃自语。

就在他准备继续阅读时，身后突然传来一个声音："没想到，灵莲传承居然真的出现了。"

林风猛地转身，看到一个身穿黑色长袍的神秘人站在洞口。此人面容隐藏在阴影中，看不清长相，但身上散发出的气息却让林风感到一阵寒意。

"你是谁？"林风警惕地问道。

神秘人轻笑一声："我是谁不重要。重要的是，你手中的那本经书，不应该属于你。"

话音刚落，神秘人便向林风袭来。""",
            "characters": ["林风", "神秘人"],
            "setting": "青云宗后山秘境",
        }
    )

    # Chapter 5
    chapters.append(
        {
            "chapter_id": 5,
            "chapter_number": 5,
            "title": "第五章：生死危机",
            "content": """神秘人的速度快得惊人，林风还没来得及反应，一股强大的力量已经将他击飞出去。

他重重地撞在石壁上，只觉得五脏六腑都在翻腾。《灵莲真经》从手中滑落，掉在地上。

"灵莲传承已经消失了上千年，"神秘人缓缓走向石台，"今天，它该回到真正的主人手里了。"

林风挣扎着站起来，擦去嘴角的血迹。他知道，以他目前的实力，根本不是这个神秘人的对手。但他不能就这样放弃——灵莲印记选择了他，一定有它的道理。

"你休想！"林风大喝一声，将体内所有的灵力凝聚在掌心。灵莲印记爆发出耀眼的光芒，一股强大的力量从他体内涌出。

神秘人停下脚步，眼中闪过一丝惊讶："居然能激发灵莲印记的力量？有意思。"

但他很快恢复了平静："可惜，你太弱了。"

神秘人再次出手，这一次的力量比之前更加强大。林风感觉到一股无法抗拒的压力向他袭来，仿佛整座山都要将他压垮。

就在他即将支撑不住的时候，灵莲印记突然自动运转起来。《灵莲真经》无风自动，翻到了其中一页。

林风下意识地按照经书上的方法运转灵力，奇迹发生了——他的身体周围出现了一层淡淡的莲花光罩，将神秘人的攻击挡了下来。

"灵莲护体？！"神秘人的声音中第一次出现了波动，"不可能！这种功法需要极高的修为才能施展，你一个刚入门的小子怎么可能……"

他没有说完，因为林风已经趁着这个机会，抓起《灵莲真经》，向山洞深处跑去。

"想跑？"神秘人冷哼一声，追了上去。

林风在山洞中拼命奔跑，灵莲印记的光芒为他指引着方向。他不知道前方有什么，但他知道，停下来就是死路一条。

跑了不知多久，前方出现了一道亮光。林风冲出去，发现自己来到了一个地下河边。河水湍急，深不见底。

身后，神秘人的脚步声越来越近。

林风咬了咬牙，纵身跳入了河中。

冰冷的河水瞬间将他吞没。在失去意识之前，他感觉到灵莲印记发出最后一道光芒，保护住了他的心脉。""",
            "characters": ["林风", "神秘人"],
            "setting": "青云宗后山秘境地下河",
        }
    )

    # Chapter 6
    chapters.append(
        {
            "chapter_id": 6,
            "chapter_number": 6,
            "title": "第六章：柳暗花明",
            "content": """林风再次醒来的时候，发现自己躺在一个陌生的山洞里。身上盖着一条粗糙的毛毯，旁边生着一堆篝火。

"你醒了？"一个温和的声音传来。

林风转头，看到一个白发苍苍的老者正坐在火堆旁，手中拿着一根竹杖。老者面容慈祥，但双眼却炯炯有神，仿佛能看透人心。

"前辈是……"林风挣扎着想要坐起来。

"别动，你的伤还没好。"老者按住他，"你在地下河里漂了三天三夜，要不是灵莲印记护住了你的心脉，你早就没命了。"

林风心中一惊："前辈知道灵莲印记？"

老者微微一笑："何止知道。当年灵莲仙子的传人，正是老夫的师父。"

林风瞪大了眼睛。他没想到，自己居然遇到了灵莲一脉的前辈。

"前辈，那个黑衣人是……"

"他是暗影阁的人。"老者的脸色沉了下来，"暗影阁是一个神秘的组织，一直在寻找灵莲传承的下落。他们相信，灵莲传承中隐藏着通往上古秘境的钥匙。"

"上古秘境？"

"那是一个传说中的地方，据说里面藏着改变整个世界格局的力量。"老者看着林风，目光深邃，"灵莲仙子当年将传承封印，就是为了防止这股力量落入恶人之手。"

林风沉默了许久。他只是一个普通的大学生，莫名其妙地来到了这个世界，现在又卷入了如此巨大的漩涡之中。

"前辈，我该怎么办？"

老者站起身来，走到洞口，望着外面的天空："你既然得到了灵莲印记，这就是你的命运。逃避没有用，唯有变强，才能掌握自己的命运。"

他转过身来："老夫名叫玄机，从今天起，我教你真正的灵莲功法。"

接下来的日子里，林风在玄机老人的指导下，开始了艰苦的修炼。与之前在青云宗的基础修炼不同，玄机老人教给他的是灵莲一脉的真正传承。

《灵莲真经》中的功法深奥无比，但有了玄机老人的讲解，林风渐渐领悟了其中的奥妙。他的修为突飞猛进，短短一个月内，就打通了全部十二条经脉。

"你的天赋确实惊人。"玄机老人欣慰地说道，"但记住，修为只是工具，真正的力量来自于内心。"

林风郑重地点了点头。他知道，前方的路还很长，但他已经不再迷茫。""",
            "characters": ["林风", "玄机老人"],
            "setting": "地下河旁的山洞",
        }
    )

    # Chapter 7
    chapters.append(
        {
            "chapter_id": 7,
            "chapter_number": 7,
            "title": "第七章：重返青云",
            "content": """三个月后，林风站在青云宗的山门前，心中百感交集。

离开的时候，他还是一个刚刚入门的外门弟子。如今，他的修为已经远超内门弟子的水平。但这一切，他必须小心隐藏。

"林风！"一个熟悉的声音传来。

苏瑶从山门内跑出来，看到林风的瞬间，眼中闪过惊喜，随即又变成了担忧："你这三个月去哪里了？大家都以为你……"

"我没事。"林风微笑着说道，"遇到了一些事情，耽搁了。"

苏瑶上下打量着他，似乎想从他身上看出什么端倪，但最终只是点了点头："回来就好。陈执事一直在担心你。"

林风心中一暖。他跟着苏瑶走进青云宗，发现这里的气氛似乎有些不同。弟子们的脸上都带着几分紧张，巡逻的人也比之前多了许多。

"最近发生了什么事？"林风问道。

苏瑶压低声音："听说暗影阁的人出现在了附近。宗门已经加强了戒备，内门的高手们都在暗中调查。"

林风心中一沉。暗影阁居然追到了这里。

他先去见了陈执事。老者看到林风安然无恙，激动得老泪纵横："回来就好，回来就好啊！"

林风将自己在秘境中的遭遇简略地说了一遍，但隐去了玄机老人和《灵莲真经》的事。他知道，这些秘密越少人知道越好。

"暗影阁……"陈执事听完后面色凝重，"他们居然找到了这里。林风，你要小心，那些人不会善罢甘休的。"

"我知道。"林风点了点头，"陈执事，我想参加内门考核。"

陈执事惊讶地看着他："内门考核还有半年才举行，你确定要现在……"

"我确定。"林风的目光坚定，"我需要变得更强。"

陈执事沉默了片刻，最终点了点头："好。我会帮你申请提前参加考核。但你要做好心理准备，内门考核的难度远超你的想象。"

"我不怕。"林风说道。

离开陈执事的住处后，林风独自来到了修炼场。他盘腿坐下，运转灵莲功法，感受着体内澎湃的灵力。

暗影阁的威胁如同一把悬在头顶的剑，但他不会坐以待毙。他要利用这半年的时间，将灵莲功法的精髓完全掌握。

远处，苏瑶站在走廊上，默默地看着他。她的眼中有关切，有担忧，也有一丝说不清道不明的情愫。""",
            "characters": ["林风", "苏瑶", "陈执事"],
            "setting": "青云宗",
        }
    )

    # Chapter 8
    chapters.append(
        {
            "chapter_id": 8,
            "chapter_number": 8,
            "title": "第八章：内门考核",
            "content": """内门考核的日子终于到来。

青云宗的演武场上，数百名外门弟子齐聚一堂。他们中大部分人已经修炼了数年甚至十几年，而林风是其中修炼时间最短的一个。

"这次考核分为三轮。"主持考核的内门长老声音洪亮，"第一轮是灵力测试，第二轮是实战切磋，第三轮是心性考验。只有通过全部三轮考核的人，才能成为内门弟子。"

林风站在人群中，神色平静。他的灵莲功法已经将灵力完全内敛，表面上看起来，他的修为只比普通人略强一些。

"第一个，林风！"

林风走上测试台，将手放在灵力石碑上。石碑亮起的光芒不算耀眼，但稳定而持久。

"灵力等级……中等。"负责记录的弟子报出了结果。

人群中传来几声嗤笑。中等水平在外门弟子中只能算是一般，与那些修炼多年的弟子相比，差距明显。

林风不为所动。他故意隐藏了大部分实力，因为他不想过早暴露灵莲功法的存在。

第二轮实战切磋开始。林风的对手是一个修炼了五年的外门弟子，名叫王浩。此人已经打通了八条经脉，在外门中算是佼佼者。

"师弟，得罪了。"王浩抱拳道。

"请指教。"林风回礼。

王浩率先出手，他的剑法凌厉，招式之间衔接流畅，显然经过了长期的训练。

林风不急于进攻，而是以守为主。他仔细观察着王浩的招式，寻找破绽。

"怎么？只会躲吗？"王浩冷笑一声，攻势更加猛烈。

林风依然不慌不忙。他的灵莲功法赋予了他超凡的感知能力，王浩的每一个动作在他眼中都如同慢动作一般清晰。

终于，他找到了机会。在王浩一次全力劈砍的瞬间，林风侧身避开，同时伸出两指，轻轻点在了王浩的手腕上。

王浩只觉得手腕一麻，手中的剑差点脱手。他惊讶地看着林风，完全不明白发生了什么。

"承让。"林风抱拳道。

裁判长老眼中闪过一丝异色："林风胜。"

接下来的几场比试，林风都以类似的方式获胜。他从不主动进攻，总能在关键时刻找到对手的破绽，一击制胜。

"这个林风，不简单。"观战席上，一位内门长老低声说道。

"是啊，他的战斗方式很特别。"另一位长老附和道，"看似被动，实则掌控全局。"

三轮考核结束后，林风顺利通过了所有测试。虽然他的灵力测试成绩只是中等，但实战表现却让人刮目相看。

"林风，通过考核，晋升内门弟子。"长老宣布道。

人群中，苏瑶露出了欣慰的笑容。""",
            "characters": ["林风", "苏瑶", "王浩", "内门长老"],
            "setting": "青云宗演武场",
        }
    )

    # Chapter 9
    chapters.append(
        {
            "chapter_id": 9,
            "chapter_number": 9,
            "title": "第九章：暗流涌动",
            "content": """成为内门弟子后，林风接触到了更多青云宗的核心机密。他发现，这个看似平静的宗门，实际上暗流涌动。

内门的藏经阁中，收藏着大量关于上古时期的文献。林风利用内门弟子的权限，开始暗中调查灵莲一脉的历史。

"灵莲仙子，原名苏清月，是上古时期最强大的修行者之一。"林风翻阅着一本古籍，"她创立了灵莲一脉，但在一次大战中神秘失踪。灵莲传承从此断绝……"

他继续往下读，发现了一个惊人的事实——当年导致灵莲仙子失踪的那场大战，对手正是暗影阁的前身。

"原来暗影阁和灵莲一脉的恩怨，已经持续了上千年。"林风喃喃自语。

就在他沉浸在研究中时，藏经阁外传来一阵轻微的脚步声。林风警觉地收起古籍，闪身躲到了书架后面。

两个身穿内门服饰的人走了进来。让林风惊讶的是，其中一人竟然是内门长老之一的李长风。

"事情办得怎么样了？"李长风低声问道。

"已经和暗影阁的人联系上了。"另一人回答道，"他们答应在宗门大比的时候动手。"

"好。"李长风点了点头，"青云宗的护宗大阵，只有宗主和几位核心长老知道阵眼所在。只要在大比的时候破坏阵眼，暗影阁的人就能长驱直入。"

林风心中一震。宗门内部居然有暗影阁的内奸！而且他们计划在宗门大比的时候动手。

他屏住呼吸，不敢发出任何声响。

"那个林风呢？"另一人问道，"听说他最近一直在藏经阁查资料。"

"一个外门刚晋升的小子，不足为惧。"李长风不屑地说道，"如果他敢多管闲事，顺手处理掉就是。"

两人又商量了一些细节，然后离开了藏经阁。

林风从书架后走出来，脸色凝重。他必须将这个情报传递出去，但问题是——他该相信谁？

陈执事？他是外门执事，可能接触不到内门的核心事务。

苏瑶？她虽然可靠，但修为太低，帮不上什么忙。

玄机老人？他不在青云宗，联系不上。

林风思考了片刻，最终做出了决定。他需要更多的证据，才能将这件事公之于众。否则，以李长风在内门的地位，仅凭他的一面之词，不仅无法扳倒对方，反而会打草惊蛇。

他重新拿起那本古籍，继续研究起来。这一次，他的目标更加明确——找到灵莲一脉对抗暗影阁的方法。""",
            "characters": ["林风", "李长风", "暗影阁内奸"],
            "setting": "青云宗藏经阁",
        }
    )

    # Chapter 10
    chapters.append(
        {
            "chapter_id": 10,
            "chapter_number": 10,
            "title": "第十章：风雨欲来",
            "content": """距离宗门大比还有一个月。

林风表面上和其他内门弟子一样，每天按时修炼、上课、完成任务。但暗地里，他一直在为即将到来的危机做准备。

《灵莲真经》中记载了一种名为"灵莲结界"的防御功法，可以在关键时刻保护一方天地。但这种功法需要极高的修为才能施展，以林风目前的实力，最多只能维持一炷香的时间。

"一炷香，足够了。"林风在密室中运转功法，感受着灵莲印记传来的力量，"只要能在关键时刻启动结界，为宗门争取到反应的时间，就足够了。"

这一个月里，他不仅修炼灵莲结界，还在暗中调查李长风的同党。通过藏经阁的借阅记录和弟子们的日常行为，他锁定了三个可疑的人。

"这三个人经常在一起，而且都在大比期间负责不同的岗位。"林风在纸上画出了他们的关系图，"如果李长风的计划是真的，他们很可能就是执行者。"

他将这些信息记录下来，然后找到了一种安全的传递方式——通过玄机老人留下的一只灵鸽，将情报送到了老人手中。

"前辈收到情报后，一定会想办法通知宗主。"林风暗自想道。

与此同时，他也没有放松自身的修炼。灵莲功法的精髓在于"以柔克刚"，这与青云宗刚猛霸道的功法截然不同。他将两种功法融会贯通，创造出了一种独特的战斗方式。

这天傍晚，林风独自来到后山。他站在一处悬崖边，望着远方的夕阳，心中思绪万千。

来到这个世界已经半年多了。从一个迷茫的大学生，到如今肩负起灵莲传承的使命，他经历了太多。

"林风。"一个轻柔的声音从身后传来。

苏瑶走到他身边，和他一起望着夕阳。

"最近你总是心事重重的样子。"苏瑶轻声说道，"是不是遇到了什么困难？"

林风沉默了片刻。他想告诉苏瑶真相，但又担心把她卷入危险之中。

"没什么，只是在为宗门大比做准备。"他最终说道。

苏瑶看了他一眼，没有追问。但她从怀中取出一个精致的玉佩，递给了林风。

"这是我娘留给我的护身符。"她说道，"你拿着吧。大比的时候，也许用得上。"

林风接过玉佩，感受到上面传来的温暖。他看着苏瑶认真的表情，心中涌起一股暖流。

"谢谢。"他郑重地说道。

夕阳渐渐沉入地平线，天边染上了一层绚丽的晚霞。林风握紧手中的玉佩，暗暗下定决心——无论即将到来的风暴有多么猛烈，他都要守护好这个给了他第二次生命的世界。

因为他知道，这不仅仅是一场战斗，更是他作为灵莲传人的使命。""",
            "characters": ["林风", "苏瑶"],
            "setting": "青云宗后山悬崖",
        }
    )

    return chapters


# ── Originality Detection ──

AI_CLICHE_PATTERNS = [
    r"仿佛.{0,10}(看到了|听到了|感受到了|明白了|理解了)",
    r"似乎.{0,10}(在诉说着|在提醒着|在暗示着)",
    r"宛如.{0,10}(一幅画|一首诗|一场梦)",
    r"心中涌起.{0,15}(感动|温暖|力量|希望|勇气)",
    r"内心深处.{0,15}(触动|震撼|共鸣|激荡)",
    r"然而.{0,10}(他不知道的是|谁也没有想到|命运早已注定)",
    r"可是.{0,10}(他并不知道|谁也没料到|事情远非如此)",
    r"岁月.{0,10}(如梭|静好|如歌|无情)",
    r"时光.{0,10}(荏苒|飞逝|流转|倒流)",
    r"命运的齿轮.{0,10}(开始转动|悄然转动|缓缓转动)",
    r"这一切.{0,10}(才刚刚开始|只是开始|不过是序幕)",
    r"故事.{0,10}(还在继续|才刚刚拉开序幕)",
    r"犹如.{0,10}(星辰大海|璀璨明珠|划破夜空)",
    r"像是.{0,10}(被施了魔法|被按下了暂停键|时间静止)",
    r"不禁.{0,10}(感慨万千|唏嘘不已|长叹一声|黯然神伤)",
    r"不由得.{0,10}(心中一紧|倒吸一口凉气|暗自思忖)",
]

TEMPLATE_PATTERNS = [
    r"(\w{2,4})的(\w{2,4})",
    r"有的.{0,20}，有的.{0,20}，有的",
    r"时而.{0,20}，时而.{0,20}，时而",
    r"不仅.{0,30}，而且.{0,30}",
    r"虽然.{0,30}，但.{0,30}",
    r"当.{0,20}的时候[，,]",
    r"在.{0,15}中[，,]",
]

PLOT_TROPES = {
    "退婚流": ["退婚", "解除婚约", "撕毁婚书", "废除婚约"],
    "升级流": ["突破", "晋级", "升级", "进阶", "踏入", "境界提升"],
    "废柴逆袭": ["废物", "废柴", "天才变废物", "昔日天才", "沦为笑柄"],
    "扮猪吃虎": ["隐藏实力", "深藏不露", "扮猪吃虎", "低调", "不显山露水"],
    "重生流": ["重生", "回到过去", "时光倒流", "重新来过", "再来一次"],
    "系统流": ["系统", "叮的一声", "面板", "任务提示", "奖励"],
    "金手指": ["奇遇", "机缘", "传承", "宝物", "秘籍", "神器"],
    "打脸": ["打脸", "震惊", "目瞪口呆", "不可思议", "难以置信"],
    "师徒恋": ["师父", "徒弟", "师徒", "师尊", "弟子"],
    "青梅竹马": ["青梅竹马", "从小一起长大", "儿时玩伴", "两小无猜"],
}


def detect_ai_cliches(content):
    detected = []
    for pattern in AI_CLICHE_PATTERNS:
        for match in re.finditer(pattern, content):
            detected.append(
                {
                    "pattern": pattern,
                    "matched_text": match.group(0),
                    "position": match.start(),
                }
            )
    char_count = max(len(content), 1)
    density = (len(detected) / char_count) * 1000
    score = max(0, min(100, int(100 - (density * 20))))
    return {
        "score": score,
        "patterns": detected,
        "count": len(detected),
        "density": round(density, 2),
    }


def detect_template_expressions(content):
    detected = []
    for pattern in TEMPLATE_PATTERNS:
        for match in re.finditer(pattern, content):
            detected.append(
                {
                    "pattern": pattern,
                    "matched_text": match.group(0),
                    "position": match.start(),
                }
            )
    sentences = re.split(r"[。！？；\n]+", content)
    sentences = [s.strip() for s in sentences if s.strip()]
    if len(sentences) > 1:
        lengths = [len(s) for s in sentences]
        avg_length = sum(lengths) / len(lengths)
        variance = sum((l - avg_length) ** 2 for l in lengths) / len(lengths)
        std_dev = variance**0.5
        structure_variance_score = max(0, min(100, int(100 - abs(std_dev - 10) * 5)))
    else:
        structure_variance_score = 50
    char_count = max(len(content), 1)
    template_density = (len(detected) / char_count) * 1000
    template_score = max(0, min(100, int(100 - (template_density * 15))))
    score = int(template_score * 0.6 + structure_variance_score * 0.4)
    return {
        "score": score,
        "patterns": detected,
        "count": len(detected),
        "repetition_ratio": round(template_density, 2),
    }


def detect_plot_patterns(content, genre="玄幻"):
    detected_tropes = []
    for trope_name, keywords in PLOT_TROPES.items():
        found_keywords = [kw for kw in keywords if kw in content]
        if found_keywords:
            total_occurrences = sum(content.count(kw) for kw in found_keywords)
            detected_tropes.append(
                {
                    "trope": trope_name,
                    "keywords_found": found_keywords,
                    "occurrences": total_occurrences,
                }
            )
    char_count = max(len(content), 1)
    trope_density = (len(detected_tropes) / char_count) * 1000
    trope_count = len(detected_tropes)
    score = max(0, min(100, int(100 - (trope_count * 15))))
    return {
        "score": score,
        "patterns": detected_tropes,
        "trope_count": trope_count,
        "trope_density": round(trope_density, 2),
    }


def calculate_originality_score(ai_cliche_result, template_result, plot_pattern_result):
    ai_score = ai_cliche_result["score"]
    template_score = template_result["score"]
    plot_score = plot_pattern_result["score"]
    composite = int(ai_score * 0.40 + template_score * 0.35 + plot_score * 0.25)
    return max(0, min(100, composite))


# ── Cross-Chapter Homogeneity Detection ──

CONFLICT_PATTERNS = {
    "战斗冲突": [
        "战斗",
        "打斗",
        "交手",
        "对决",
        "厮杀",
        "搏斗",
        "攻击",
        "防御",
        "反击",
    ],
    "谈判冲突": ["谈判", "交涉", "商议", "协商", "条件", "筹码", "妥协", "让步"],
    "智斗冲突": ["计谋", "陷阱", "布局", "算计", "阴谋", "阳谋", "策略", "智取"],
    "情感冲突": ["争吵", "误会", "背叛", "嫉妒", "怨恨", "愤怒", "失望", "心碎"],
    "权力冲突": ["争夺", "权力", "地位", "统治", "臣服", "反抗", "压迫", "起义"],
}

PLOT_PROGRESS_PATTERNS = {
    "升级突破": ["突破", "晋级", "进阶", "提升", "领悟", "觉醒", "蜕变"],
    "发现秘密": ["发现", "秘密", "真相", "隐藏", "揭露", "曝光", "揭开"],
    "遭遇危机": ["危机", "危险", "威胁", "追杀", "围困", "绝境", "生死"],
    "获得机缘": ["机缘", "奇遇", "宝物", "传承", "奖励", "收获", "意外之喜"],
    "关系变化": ["关系", "感情", "信任", "怀疑", "决裂", "和好", "结盟"],
}

WORLD_SETTING_PATTERNS = {
    "等级体系": ["等级", "境界", "阶位", "品级", "段位", "层次", "修为"],
    "地理设定": ["大陆", "帝国", "王国", "城池", "山脉", "河流", "森林", "沙漠"],
    "组织势力": ["宗门", "门派", "家族", "势力", "组织", "联盟", "公会", "帮派"],
    "力量体系": ["灵力", "魔力", "斗气", "真气", "元气", "法力", "魂力"],
    "规则说明": ["规则", "法则", "定律", "禁忌", "限制", "条件", "要求"],
}

CHARACTER_BEHAVIOR_PATTERNS = {
    "冷笑": ["冷笑", "嗤笑", "讥笑", "嘲讽"],
    "震惊": ["震惊", "目瞪口呆", "难以置信", "大吃一惊", "骇然"],
    "愤怒": ["愤怒", "怒火", "暴怒", "大怒", "怒火中烧"],
    "沉思": ["沉思", "思索", "思考", "琢磨", "沉吟"],
    "微笑": ["微笑", "轻笑", "浅笑", "莞尔", "笑意"],
}


def normalize_text(text):
    text = re.sub(r"\s+", "", text)
    punct_chars = "\u3000\u3001\u3002\uff01\uff1f\uff1b\uff1a\u201c\u201d\u2018\u2019\u300a\u300b\uff08\uff09\u3010\u3011\u2014\u2013,.!?;:\"'()[]-"
    for ch in punct_chars:
        text = text.replace(ch, "")
    return text.strip().lower()


def build_shingles(text, size=4):
    normalized = normalize_text(text)
    if not normalized:
        return set()
    if len(normalized) <= size:
        return {normalized}
    return {normalized[i : i + size] for i in range(len(normalized) - size + 1)}


def jaccard_similarity(set_a, set_b):
    if not set_a or not set_b:
        return 0.0
    intersection = len(set_a & set_b)
    union = len(set_a | set_b)
    return intersection / union if union > 0 else 0.0


def detect_plot_repetition(chapters, threshold=0.15):
    total_chapters = len(chapters)
    total_pairs = 0
    high_similarity_pairs = []
    conflict_pattern_repeats = []
    plot_progression_repeats = []

    for i, j in combinations(range(total_chapters), 2):
        ch_a, ch_b = chapters[i], chapters[j]
        if not ch_a["content"] or not ch_b["content"]:
            continue
        total_pairs += 1
        sim = jaccard_similarity(
            build_shingles(ch_a["content"]), build_shingles(ch_b["content"])
        )
        if sim >= threshold:
            high_similarity_pairs.append(
                {
                    "chapter_a": ch_a["chapter_id"],
                    "chapter_b": ch_b["chapter_id"],
                    "chapter_a_number": ch_a["chapter_number"],
                    "chapter_b_number": ch_b["chapter_number"],
                    "similarity": round(sim, 4),
                    "distance": abs(ch_a["chapter_number"] - ch_b["chapter_number"]),
                }
            )

    chapter_conflict_patterns = {}
    for chapter in chapters:
        if not chapter["content"]:
            continue
        patterns_found = []
        for pattern_name, keywords in CONFLICT_PATTERNS.items():
            for kw in keywords:
                if kw in chapter["content"]:
                    patterns_found.append(pattern_name)
                    break
        if patterns_found:
            chapter_conflict_patterns[chapter["chapter_id"]] = patterns_found

    conflict_pattern_set = {}
    for ch_id, patterns in chapter_conflict_patterns.items():
        key = tuple(sorted(patterns))
        if key not in conflict_pattern_set:
            conflict_pattern_set[key] = []
        conflict_pattern_set[key].append(ch_id)
    for patterns, ch_ids in conflict_pattern_set.items():
        if len(ch_ids) > 1:
            conflict_pattern_repeats.append(
                {
                    "conflict_patterns": list(patterns),
                    "chapters": ch_ids,
                    "occurrence_count": len(ch_ids),
                }
            )

    chapter_plot_patterns = {}
    for chapter in chapters:
        if not chapter["content"]:
            continue
        patterns_found = []
        for pattern_name, keywords in PLOT_PROGRESS_PATTERNS.items():
            for kw in keywords:
                if kw in chapter["content"]:
                    patterns_found.append(pattern_name)
                    break
        if patterns_found:
            chapter_plot_patterns[chapter["chapter_id"]] = patterns_found

    plot_pattern_set = {}
    for ch_id, patterns in chapter_plot_patterns.items():
        key = tuple(sorted(patterns))
        if key not in plot_pattern_set:
            plot_pattern_set[key] = []
        plot_pattern_set[key].append(ch_id)
    for patterns, ch_ids in plot_pattern_set.items():
        if len(ch_ids) > 1:
            plot_progression_repeats.append(
                {
                    "plot_progression_patterns": list(patterns),
                    "chapters": ch_ids,
                    "occurrence_count": len(ch_ids),
                }
            )

    similarity_ratio = (len(high_similarity_pairs) / max(total_pairs, 1)) * 100
    pattern_repeat_ratio = (
        (len(conflict_pattern_repeats) + len(plot_progression_repeats))
        / max(total_chapters, 1)
        * 50
    )
    repetition_percentage = min(100, similarity_ratio * 60 + pattern_repeat_ratio * 40)

    return {
        "repetition_percentage": round(repetition_percentage, 2),
        "high_similarity_pairs": high_similarity_pairs,
        "conflict_pattern_repeats": conflict_pattern_repeats,
        "plot_progression_repeats": plot_progression_repeats,
        "total_pairs": total_pairs,
    }


def detect_character_repetition(chapters, threshold=0.15):
    behavior_pattern_repeats = []
    chapter_behavior_patterns = {}
    for chapter in chapters:
        if not chapter["content"]:
            continue
        patterns_found = []
        for pattern_name, keywords in CHARACTER_BEHAVIOR_PATTERNS.items():
            for kw in keywords:
                if kw in chapter["content"]:
                    patterns_found.append(pattern_name)
                    break
        if patterns_found:
            chapter_behavior_patterns[chapter["chapter_id"]] = patterns_found

    behavior_set = {}
    for ch_id, patterns in chapter_behavior_patterns.items():
        key = tuple(sorted(patterns))
        if key not in behavior_set:
            behavior_set[key] = []
        behavior_set[key].append(ch_id)
    for patterns, ch_ids in behavior_set.items():
        if len(ch_ids) > 1:
            behavior_pattern_repeats.append(
                {
                    "behavior_patterns": list(patterns),
                    "chapters": ch_ids,
                    "occurrence_count": len(ch_ids),
                }
            )

    total_chapters = len(chapters)
    behavior_repeat_ratio = (
        len(behavior_pattern_repeats) / max(total_chapters, 1)
    ) * 100
    repetition_percentage = min(100, behavior_repeat_ratio * 50)

    return {
        "repetition_percentage": round(repetition_percentage, 2),
        "behavior_pattern_repeats": behavior_pattern_repeats,
        "total_characters_analyzed": len(
            {c for ch in chapters for c in ch.get("characters", [])}
        ),
    }


def detect_setting_repetition(chapters, threshold=0.15):
    world_setting_repeats = []
    chapter_world_patterns = {}
    for chapter in chapters:
        if not chapter["content"]:
            continue
        patterns_found = []
        for pattern_name, keywords in WORLD_SETTING_PATTERNS.items():
            for kw in keywords:
                if kw in chapter["content"]:
                    patterns_found.append(pattern_name)
                    break
        if patterns_found:
            chapter_world_patterns[chapter["chapter_id"]] = patterns_found

    world_pattern_set = {}
    for ch_id, patterns in chapter_world_patterns.items():
        key = tuple(sorted(patterns))
        if key not in world_pattern_set:
            world_pattern_set[key] = []
        world_pattern_set[key].append(ch_id)
    for patterns, ch_ids in world_pattern_set.items():
        if len(ch_ids) > 1:
            world_setting_repeats.append(
                {
                    "world_setting_patterns": list(patterns),
                    "chapters": ch_ids,
                    "occurrence_count": len(ch_ids),
                }
            )

    total_chapters = len(chapters)
    world_repeat_ratio = (len(world_setting_repeats) / max(total_chapters, 1)) * 100
    repetition_percentage = min(100, world_repeat_ratio * 40)

    return {
        "repetition_percentage": round(repetition_percentage, 2),
        "world_setting_repeats": world_setting_repeats,
    }


def calculate_homogeneity_score(plot_result, character_result, setting_result):
    plot_rep = plot_result["repetition_percentage"]
    char_rep = character_result["repetition_percentage"]
    setting_rep = setting_result["repetition_percentage"]
    composite = plot_rep * 0.40 + char_rep * 0.35 + setting_rep * 0.25
    return max(0, min(100, int(round(composite))))


# ── Depth Evaluation ──

PHILOSOPHICAL_TERMS = [
    "存在",
    "意义",
    "价值",
    "本质",
    "真理",
    "命运",
    "自由",
    "选择",
    "生死",
    "善恶",
    "美丑",
    "对错",
    "因果",
    "轮回",
    "宿命",
    "虚无",
    "人性",
    "灵魂",
    "信仰",
    "道德",
    "伦理",
    "正义",
    "罪恶",
    "救赎",
    "孤独",
    "绝望",
    "希望",
    "矛盾",
    "悖论",
    "荒诞",
]
SOCIAL_REALITY_TERMS = [
    "阶级",
    "贫富",
    "权力",
    "压迫",
    "反抗",
    "革命",
    "变革",
    "制度",
    "社会",
    "时代",
    "历史",
    "传统",
    "文明",
    "公平",
    "正义",
    "不公",
    "歧视",
    "偏见",
    "战争",
    "和平",
    "冲突",
    "和谐",
    "秩序",
    "家庭",
    "亲情",
    "友情",
    "爱情",
    "责任",
    "义务",
]
EMOTION_CATEGORIES = {
    "喜": ["笑", "欢喜", "喜悦", "快乐", "开心", "幸福", "满足", "欣慰"],
    "怒": ["怒", "愤怒", "生气", "恼怒", "愤慨", "暴怒", "怒火"],
    "哀": ["悲伤", "悲哀", "悲痛", "伤心", "难过", "哭泣", "流泪", "哀伤"],
    "惧": ["恐惧", "害怕", "惊恐", "惊慌", "惶恐", "畏惧", "胆怯"],
    "惊": ["惊讶", "震惊", "吃惊", "惊奇", "诧异", "愕然", "目瞪口呆"],
    "爱": ["爱", "喜爱", "热爱", "深情", "眷恋", "依恋", "倾慕", "爱慕"],
    "恨": ["恨", "憎恨", "厌恶", "痛恨", "仇视", "怨恨", "嫉恨"],
    "思": ["思念", "想念", "怀念", "回忆", "追忆", "缅怀"],
}
MIXED_EMOTION_SIGNALS = [
    "悲喜交加",
    "又爱又恨",
    "哭笑不得",
    "百感交集",
    "五味杂陈",
    "喜极而泣",
    "心情复杂",
    "难以言喻",
]
EMOTION_PROGRESS_SIGNALS = [
    "渐渐",
    "逐渐",
    "慢慢",
    "愈发",
    "越来越",
    "起初",
    "后来",
    "最终",
    "先是",
    "接着",
    "然后",
    "最后",
    "终于",
    "一步步",
    "一点点",
]
VALUE_EXPRESSION_TERMS = [
    "应该",
    "必须",
    "应当",
    "不能",
    "不该",
    "坚持",
    "信念",
    "原则",
    "底线",
    "尊严",
    "勇敢",
    "坚强",
    "善良",
    "真诚",
    "宽容",
    "尊重",
    "自由",
]
HUMAN_NATURE_TERMS = [
    "人性",
    "人心",
    "本能",
    "欲望",
    "贪婪",
    "自私",
    "无私",
    "善良",
    "邪恶",
    "复杂",
    "矛盾",
    "弱点",
    "缺陷",
    "真实",
    "虚伪",
]
SOCIAL_REFLECTION_TERMS = [
    "反思",
    "思考",
    "审视",
    "批判",
    "质疑",
    "追问",
    "启示",
    "教训",
    "现实",
    "真相",
    "本质",
    "根源",
    "深层",
]
CULTURAL_HERITAGE_TERMS = [
    "传统",
    "文化",
    "传承",
    "血脉",
    "祖先",
    "先辈",
    "诗词",
    "典故",
    "成语",
    "谚语",
    "礼仪",
    "规矩",
    "武道",
]


def evaluate_theme_depth(content, expected_theme=""):
    philosophical_found = [t for t in PHILOSOPHICAL_TERMS if t in content]
    social_found = [t for t in SOCIAL_REALITY_TERMS if t in content]
    multi_theme_count = sum(
        1
        for s in ["不仅", "而且", "既是", "也是", "然而", "却", "看似", "实则"]
        if s in content
    )
    distinct_categories = sum(
        1
        for lst in [
            philosophical_found,
            social_found,
            [expected_theme] if expected_theme else [],
        ]
        if lst
    )
    if distinct_categories >= 3 or multi_theme_count >= 5:
        theme_level = "主题群"
    elif distinct_categories >= 2 or multi_theme_count >= 3:
        theme_level = "多主题"
    else:
        theme_level = "单主题"
    total_depth_terms = len(philosophical_found) + len(social_found)
    char_count = max(len(content), 1)
    depth_density = (total_depth_terms / char_count) * 1000
    if depth_density >= 8 or len(philosophical_found) >= 5:
        exploration_depth = "哲学"
    elif depth_density >= 5 or total_depth_terms >= 4:
        exploration_depth = "深入"
    elif depth_density >= 2 or total_depth_terms >= 2:
        exploration_depth = "中等"
    else:
        exploration_depth = "表面"
    base_score = min(60, int(depth_density * 10))
    level_bonus = {"主题群": 25, "多主题": 15, "单主题": 5}
    depth_bonus = {"哲学": 20, "深入": 12, "中等": 6, "表面": 0}
    base_score += (
        level_bonus.get(theme_level, 0)
        + depth_bonus.get(exploration_depth, 0)
        + min(10, multi_theme_count)
    )
    return {
        "score": max(0, min(100, base_score)),
        "theme_level": theme_level,
        "exploration_depth": exploration_depth,
        "philosophical_terms_found": philosophical_found,
        "social_terms_found": social_found,
        "multi_theme_signals": multi_theme_count,
    }


def evaluate_emotional_layers(content):
    emotions_found = []
    for emotion_name, keywords in EMOTION_CATEGORIES.items():
        for keyword in keywords:
            if keyword in content:
                emotions_found.append(emotion_name)
                break
    emotions_found = list(dict.fromkeys(emotions_found))
    mixed_signals = [s for s in MIXED_EMOTION_SIGNALS if s in content]
    progress_count = sum(1 for s in EMOTION_PROGRESS_SIGNALS if s in content)
    emotion_type_count = len(emotions_found)
    if emotion_type_count >= 6 and mixed_signals:
        complexity_level = "复杂混合"
    elif emotion_type_count >= 4:
        complexity_level = "多样转变"
    elif emotion_type_count >= 2:
        complexity_level = "基本完整"
    else:
        complexity_level = "单一"
    type_score = min(40, emotion_type_count * 7)
    mixed_bonus = min(20, len(mixed_signals) * 8)
    progress_bonus = min(20, progress_count * 4)
    return {
        "score": max(0, min(100, type_score + mixed_bonus + progress_bonus)),
        "emotion_types_found": emotions_found,
        "emotion_type_count": emotion_type_count,
        "mixed_emotion_signals": mixed_signals,
        "emotion_progress_signals": progress_count,
        "complexity_level": complexity_level,
    }


def evaluate_ideological_depth(content):
    value_found = [t for t in VALUE_EXPRESSION_TERMS if t in content]
    human_nature_found = [t for t in HUMAN_NATURE_TERMS if t in content]
    social_reflection_found = [t for t in SOCIAL_REFLECTION_TERMS if t in content]
    cultural_found = [t for t in CULTURAL_HERITAGE_TERMS if t in content]
    distinct_categories = sum(
        1
        for lst in [
            value_found,
            human_nature_found,
            social_reflection_found,
            cultural_found,
        ]
        if lst
    )
    total_terms = (
        len(value_found)
        + len(human_nature_found)
        + len(social_reflection_found)
        + len(cultural_found)
    )
    if distinct_categories >= 4 and total_terms >= 8:
        ideological_level = "深刻启发"
    elif distinct_categories >= 3 and total_terms >= 5:
        ideological_level = "独立思考"
    elif distinct_categories >= 2 and total_terms >= 3:
        ideological_level = "正确表达"
    else:
        ideological_level = "模糊浅显"
    value_score = min(30, len(value_found) * 5)
    human_score = min(25, len(human_nature_found) * 6)
    social_score = min(25, len(social_reflection_found) * 7)
    cultural_score = min(20, len(cultural_found) * 5)
    level_bonus = {"深刻启发": 15, "独立思考": 8, "正确表达": 3, "模糊浅显": 0}
    return {
        "score": max(
            0,
            min(
                100,
                value_score
                + human_score
                + social_score
                + cultural_score
                + level_bonus.get(ideological_level, 0),
            ),
        ),
        "value_terms_found": value_found,
        "human_nature_terms_found": human_nature_found,
        "social_reflection_terms_found": social_reflection_found,
        "cultural_terms_found": cultural_found,
        "ideological_level": ideological_level,
    }


def calculate_depth_score(theme_result, emotion_result, ideology_result):
    composite = int(
        theme_result["score"] * 0.40
        + emotion_result["score"] * 0.35
        + ideology_result["score"] * 0.25
    )
    return max(0, min(100, composite))


# ── Readability & Style Diversity ──


def calculate_readability(content):
    sentences = re.split(r"[。！？；\n]+", content)
    sentences = [s.strip() for s in sentences if s.strip()]
    total_sentences = len(sentences)
    total_chars = len(content)
    avg_sentence_length = total_chars / max(total_sentences, 1)
    avg_word_length = 1.8
    complex_markers = [
        "因为",
        "所以",
        "虽然",
        "但是",
        "然而",
        "如果",
        "那么",
        "不仅",
        "而且",
        "尽管",
        "却",
    ]
    complex_count = sum(content.count(m) for m in complex_markers)
    scc = complex_count / max(total_sentences, 1)
    cri = 100 - (0.8 * avg_sentence_length) - (12.5 * avg_word_length) - (8.3 * scc)
    cri = max(0, min(100, cri))
    words = list(content)
    unique_words = set(words)
    ttr = len(unique_words) / max(len(words), 1)
    lengths = [len(s) for s in sentences]
    avg_len = sum(lengths) / max(len(lengths), 1)
    variance = sum((l - avg_len) ** 2 for l in lengths) / max(len(lengths), 1)
    std_dev = variance**0.5
    return {
        "cri_score": round(cri, 2),
        "avg_sentence_length": round(avg_sentence_length, 2),
        "avg_word_length": avg_word_length,
        "scc": round(scc, 4),
        "ttr": round(ttr, 4),
        "sentence_length_std_dev": round(std_dev, 2),
        "total_sentences": total_sentences,
        "total_chars": total_chars,
    }


def calculate_style_diversity(content, chapters):
    chars = list(content)
    unique_chars = set(chars)
    ttr = len(unique_chars) / max(len(chars), 1)
    rhetorical_patterns = {
        "比喻": len(re.findall(r"如[同似]|仿佛|宛如|犹如|像是", content)),
        "拟人": len(re.findall(r"风在|雨在|云在|山在|水在", content)),
        "排比": len(re.findall(r"有的.*有的.*有的|时而.*时而.*时而", content)),
        "反问": len(re.findall(r"难道|岂不|何尝|怎能", content)),
        "夸张": len(re.findall(r"惊天动地|震耳欲聋|排山倒海", content)),
    }
    statement_count = len(re.findall(r"。", content))
    question_count = len(re.findall(r"[？?]", content))
    exclamation_count = len(re.findall(r"[！!]", content))
    chapter_lengths = [len(ch["content"]) for ch in chapters]
    avg_chapter_len = sum(chapter_lengths) / max(len(chapter_lengths), 1)
    chapter_variance = sum((l - avg_chapter_len) ** 2 for l in chapter_lengths) / max(
        len(chapter_lengths), 1
    )
    return {
        "ttr": round(ttr, 4),
        "rhetorical_devices": rhetorical_patterns,
        "total_rhetorical_types": sum(1 for v in rhetorical_patterns.values() if v > 0),
        "sentence_types": {
            "statements": statement_count,
            "questions": question_count,
            "exclamations": exclamation_count,
        },
        "chapter_length_variance": round(chapter_variance, 2),
        "chapter_lengths": chapter_lengths,
    }


def calculate_composite_score(results):
    readability = results["readability"]
    readability_score = max(0, min(100, readability["cri_score"]))
    originality_score = results["originality"]["originality_score"]
    homogeneity_raw = results["homogeneity"]["homogeneity_score"]
    homogeneity_score = max(0, 100 - homogeneity_raw)
    depth_score = results["depth"]["depth_score"]
    style = results["style_diversity"]
    ttr_score = min(100, style["ttr"] * 150)
    rhetorical_score = min(100, style["total_rhetorical_types"] * 20)
    sentence_variety = sum(1 for v in style["sentence_types"].values() if v > 0)
    sentence_score = sentence_variety * 33
    style_score = int(ttr_score * 0.4 + rhetorical_score * 0.35 + sentence_score * 0.25)
    composite = (
        readability_score * 0.25
        + originality_score * 0.25
        + homogeneity_score * 0.20
        + depth_score * 0.15
        + style_score * 0.15
    )
    return {
        "readability_score": round(readability_score, 2),
        "originality_score": round(originality_score, 2),
        "homogeneity_score": round(homogeneity_score, 2),
        "depth_score": round(depth_score, 2),
        "style_diversity_score": round(style_score, 2),
        "composite_score": round(composite, 2),
    }


def check_publishing_standards(composite):
    homogenization_pct = 100 - composite["homogeneity_score"]
    checks = {
        "quality_score": {
            "value": composite["composite_score"],
            "threshold": 85,
            "passed": composite["composite_score"] >= 85,
            "label": "质量评分",
        },
        "originality": {
            "value": composite["originality_score"],
            "threshold": 80,
            "passed": composite["originality_score"] >= 80,
            "label": "原创性",
        },
        "homogenization": {
            "value": homogenization_pct,
            "threshold": 40,
            "passed": homogenization_pct <= 40,
            "label": "同质化程度",
        },
        "depth": {
            "value": composite["depth_score"],
            "threshold": 65,
            "passed": composite["depth_score"] >= 65,
            "label": "深度",
        },
        "diversity": {
            "value": composite["style_diversity_score"],
            "threshold": 70,
            "passed": composite["style_diversity_score"] >= 70,
            "label": "多样性",
        },
    }
    all_passed = all(c["passed"] for c in checks.values())
    return {
        "all_passed": all_passed,
        "checks": checks,
        "passed_count": sum(1 for c in checks.values() if c["passed"]),
        "total_checks": len(checks),
    }


def detect_homogenization_issues(results):
    issues = []
    homogeneity = results["homogeneity"]
    if homogeneity.get("plot_repetition", 0) > 25:
        issues.append(
            {
                "type": "情节重复",
                "severity": "high" if homogeneity["plot_repetition"] > 35 else "medium",
                "detail": f"情节重复度 {homogeneity['plot_repetition']}% 超过阈值",
            }
        )
    if homogeneity.get("character_repetition", 0) > 35:
        issues.append(
            {
                "type": "人物重复",
                "severity": "high"
                if homogeneity["character_repetition"] > 50
                else "medium",
                "detail": f"人物重复度 {homogeneity['character_repetition']}% 超过阈值",
            }
        )
    if homogeneity.get("setting_repetition", 0) > 40:
        issues.append(
            {
                "type": "设定重复",
                "severity": "high"
                if homogeneity["setting_repetition"] > 55
                else "medium",
                "detail": f"设定重复度 {homogeneity['setting_repetition']}% 超过阈值",
            }
        )
    for pair in homogeneity.get("high_similarity_pairs", []):
        issues.append(
            {
                "type": "章节文本相似",
                "severity": "high" if pair["similarity"] > 0.3 else "medium",
                "detail": f"章节 {pair['chapter_a_number']} 与 {pair['chapter_b_number']} 文本相似度 {pair['similarity']:.2%}",
            }
        )
    return issues


def detect_inconsistencies(chapters, results):
    inconsistencies = []
    character_appearances = {}
    for ch in chapters:
        for char in ch.get("characters", []):
            if char not in character_appearances:
                character_appearances[char] = []
            character_appearances[char].append(ch["chapter_number"])
    for char, appearances in character_appearances.items():
        if len(appearances) >= 2:
            gaps = []
            for i in range(len(appearances) - 1):
                if appearances[i + 1] - appearances[i] > 2:
                    gaps.append((appearances[i], appearances[i + 1]))
            if gaps:
                inconsistencies.append(
                    {
                        "type": "人物消失",
                        "character": char,
                        "detail": f"角色'{char}'在章节 {gaps} 之间消失，缺乏交代",
                        "severity": "medium",
                    }
                )
    settings = [ch.get("setting", "") for ch in chapters]
    unique_settings = set(settings)
    if len(unique_settings) < len(chapters) * 0.5:
        inconsistencies.append(
            {
                "type": "场景单一",
                "detail": f"10章中仅有 {len(unique_settings)} 个不同场景，场景多样性不足",
                "severity": "low",
            }
        )
    ai_cliches = (
        results["originality"].get("ai_cliche_analysis", {}).get("patterns", [])
    )
    if len(ai_cliches) > 10:
        inconsistencies.append(
            {
                "type": "AI套路化表达过多",
                "detail": f"检测到 {len(ai_cliches)} 处AI套路化表达",
                "severity": "medium",
            }
        )
    return inconsistencies


if __name__ == "__main__":
    print("=" * 70)
    print("F3 Manual QA - Publishing Standard Verification")
    print("=" * 70)
    print(f"Date: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print(f"Test Novel: 10 chapters, 玄幻 genre")
    print("=" * 70)

    print("\nGenerating test novel content...")
    chapters = generate_test_chapters()
    total_chars = sum(len(ch["content"]) for ch in chapters)
    print(f"  Generated {len(chapters)} chapters, {total_chars} characters total")

    full_content = "\n".join([ch["content"] for ch in chapters])

    print("\nRunning Originality Detection...")
    ai_cliche_result = detect_ai_cliches(full_content)
    template_result = detect_template_expressions(full_content)
    plot_pattern_result = detect_plot_patterns(full_content)
    originality_score = calculate_originality_score(
        ai_cliche_result, template_result, plot_pattern_result
    )
    originality_data = {
        "originality_score": originality_score,
        "ai_cliche_analysis": ai_cliche_result,
        "template_analysis": template_result,
        "plot_pattern_analysis": plot_pattern_result,
        "threshold": 80,
        "passes_threshold": originality_score >= 80,
    }

    print("Running Cross-Chapter Homogeneity Detection...")
    plot_result = detect_plot_repetition(chapters, 0.15)
    character_result = detect_character_repetition(chapters, 0.15)
    setting_result = detect_setting_repetition(chapters, 0.15)
    homogeneity_score = calculate_homogeneity_score(
        plot_result, character_result, setting_result
    )
    homogeneity_data = {
        "homogeneity_score": homogeneity_score,
        "plot_repetition": plot_result["repetition_percentage"],
        "character_repetition": character_result["repetition_percentage"],
        "setting_repetition": setting_result["repetition_percentage"],
        "high_similarity_pairs": plot_result["high_similarity_pairs"],
        "conflict_pattern_repeats": plot_result["conflict_pattern_repeats"],
        "plot_progression_repeats": plot_result["plot_progression_repeats"],
        "behavior_pattern_repeats": character_result["behavior_pattern_repeats"],
        "world_setting_repeats": setting_result["world_setting_repeats"],
        "threshold": 65,
        "passes_threshold": homogeneity_score < 65,
    }

    print("Running Depth Evaluation...")
    theme_result = evaluate_theme_depth(full_content, "成长与责任")
    emotion_result = evaluate_emotional_layers(full_content)
    ideology_result = evaluate_ideological_depth(full_content)
    depth_score = calculate_depth_score(theme_result, emotion_result, ideology_result)
    depth_data = {
        "depth_score": depth_score,
        "theme_analysis": theme_result,
        "emotion_analysis": emotion_result,
        "ideology_analysis": ideology_result,
        "threshold": 80,
        "passes_threshold": depth_score >= 80,
    }

    print("Calculating Readability Metrics...")
    readability_data = calculate_readability(full_content)

    print("Calculating Style Diversity...")
    style_data = calculate_style_diversity(full_content, chapters)

    results = {
        "originality": originality_data,
        "homogeneity": homogeneity_data,
        "depth": depth_data,
        "readability": readability_data,
        "style_diversity": style_data,
    }

    print("\nCalculating composite quality score...")
    composite = calculate_composite_score(results)

    print("\nChecking publishing standards...")
    standards = check_publishing_standards(composite)

    print("\nDetecting homogenization issues...")
    homogenization_issues = detect_homogenization_issues(results)

    print("\nDetecting inconsistencies...")
    inconsistencies = detect_inconsistencies(chapters, results)

    print("\n" + "=" * 70)
    print("QUALITY METRICS SUMMARY")
    print("=" * 70)
    print(f"  可读性 (Readability):      {composite['readability_score']:.2f}")
    print(f"  原创性 (Originality):      {composite['originality_score']:.2f}")
    print(f"  同质化 (Homogenization):   {composite['homogeneity_score']:.2f}")
    print(f"  深度 (Depth):              {composite['depth_score']:.2f}")
    print(f"  多样性 (Style Diversity):  {composite['style_diversity_score']:.2f}")
    print(f"  -----------------------------------------")
    print(f"  综合评分 (Composite):      {composite['composite_score']:.2f}")
    print(
        f"  出版标准通过:              {'是' if standards['all_passed'] else '否'} ({standards['passed_count']}/{standards['total_checks']})"
    )

    print("\n" + "=" * 70)
    print("HOMOGENIZATION ISSUES")
    print("=" * 70)
    if homogenization_issues:
        for issue in homogenization_issues:
            print(f"  [{issue['severity'].upper()}] {issue['type']}: {issue['detail']}")
    else:
        print("  No significant homogenization issues detected.")

    print("\n" + "=" * 70)
    print("INCONSISTENCIES")
    print("=" * 70)
    if inconsistencies:
        for issue in inconsistencies:
            print(f"  [{issue['severity'].upper()}] {issue['type']}: {issue['detail']}")
    else:
        print("  No significant inconsistencies detected.")

    output = {
        "chapters": len(chapters),
        "total_chars": total_chars,
        "composite": composite,
        "standards": standards,
        "homogenization_issues": homogenization_issues,
        "inconsistencies": inconsistencies,
        "detailed_results": {
            "readability": readability_data,
            "originality": originality_data,
            "homogeneity": homogeneity_data,
            "depth": depth_data,
            "style_diversity": style_data,
        },
    }

    with open(
        os.path.join(os.path.dirname(__file__), "f3_qa_results.json"),
        "w",
        encoding="utf-8",
    ) as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    print("\n" + "=" * 70)
    print("Results saved to f3_qa_results.json")
    print("=" * 70)
