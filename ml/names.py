"""Name pools for the synthetic students.

Rules (checked by assert_pools_valid):
* no name used by the real staff accounts (educators Suresh, Kumar, Vasanth / developer Sangeetha)
  appears in a student name, so nobody is confused with a teacher;
* every pool entry is unique, and every generated full name is unique.
"""

RESERVED = {"suresh", "kumar", "vasanth", "sangeetha", "sangeeta"}

FIRST_NAMES = """
Aadhira Aarav Aarthi Abhinav Abhirami Abinaya Adhavan Adithi Aditya Agalya Ahalya Aishu Ajay Ajith Akash Akhila Akila Akshara
Akshay Alagu Albert Alekhya Amarnath Ambika Amirtha Amit Anand Ananya Anbu Anita Anju Ankita Annapoorani Anusha Anvesh Aparna
Aravind Archana Arivu Arul Arvind Asha Ashok Ashwini Athira Avinash Ayyappan Babu Bagya Bakiya Balamurugan Banu Barath Bavya
Bharani Bharat Bhargavi Bhuvana Bindhu Chandra Charan Charulatha Chitra Chinmayi Dakshin Darshan Deepak Deepika Devika Dhanya
Dharani Dharshini Dheeraj Dhivya Dilip Divakar Durga Ekambaram Elango Elavarasi Eswari Ezhil Gagan Gautham Geetha Gireesh
Gnanam Gomathi Gopal Gowri Gunasekar Guru Hamsa Hariharan Hemanth Hemalatha Hrithik Ilakkiya Ilango Indhu Indira Inian Isai
Jagadish Jaya Jayanth Jeeva Jegan Jenifer Jeya Jothi Joshna Kabilan Kala Kalai Kalpana Kamala Kamesh Kanimozhi Karan Karpagam
Karthika Kaushik Kavin Kavitha Kayal Keerthi Kiran Kishore Kokila Koushik Krishna Kruthika Kumaran Kusuma Lakshana Lalitha
Lavanya Leela Logesh Madhan Madhavi Madhu Magesh Mahalakshmi Mahesh Maithili Malar Malathi Manasa Manikandan Manimegalai
Manjula Mano Mathan Mathi Meera Meghana Mithun Mohana Mounika Mugilan Mukil Murali Nandhini Naren Nathan Navin Neelima Neha
Nila Nirmala Nirupama Nisha Nivedha Nivetha Oviya Padma Pallavi Pandian Paramesh Parthiban Parvathi Pavan Pavithra Poonguzhali
Poorani Poornima Pranav Pratheeka Praveen Preethi Premkumar Punitha Rajesh Rajeswari Raju Ragavi Raghav Rakesh Ramya Ranjani
Ranjith Rathna Ravindran Rekha Revanth Rishi Rithika Rohan Rohini Roshan Sabari Sadhana Sahana Sai Sakthi Samyuktha Sanjay
Sanjana Saranya Sarath Saravanan Sarika Sasi Sathya Saveetha Selvi Senthil Shalini Shankari Sharmila Shiva Shobana Shreya Shruthi
Siddharth Sindhu Sivaranjani Sivasankar Smitha Sneha Soundarya Sridhar Srija Srinath Srinidhi Srividya Subha Subiksha Sudha
Sudhakar Sugirtha Sujatha Sukanya Sumathi Sundari Sunil Surendar Suriya Susmitha Swetha Tamilarasi Tamilselvan Tejaswini
Thamarai Tharani Thilagavathi Thirumal Tilak Udhay Ugesh Uma Umesh Upasana Vaishali Vaishnavi Vallavan Vamsi Varun Vasuki
Vedha Velan Venkat Vetri Vidhya Vignesh Vijaya Vimal Vinay Vinoth Vishnu Vishwa Yaazhini Yasmin Yazhini Yogesh Yuvan Yuvaraj
Zaheer Zoya Aadhi Abishek Anjana Arthi Bhavna Chandru Charumathi Dharun Hari Jeevitha Kaviya Lokesh Mythili Nandha Prabha
Rishika Sowmiya Thanuja Uthra Varsha Yuvika
""".split()

LAST_NAMES = """
Acharya Adhikari Agarwal Ajithkumar Alagarsamy Amudhan Anandan Annamalai Arasu Arumugam Ashokan Babu Balakrishnan Balan
Balasubramanian Bhat Bhaskaran Bose Chakravarthy Chandrasekar Chellappan Chettiar Chidambaram Choudhury Dandapani Das Desai
Devarajan Dhandapani Dharmaraj Dinakaran Doraiswamy Dutta Elumalai Ganapathy Gandhi Gnanasekaran Gopalan Govindan Gowda
Gunasekaran Gupta Hegde Iyengar Jagannathan Jain Jayakumar Jayaraman Joseph Joshi Kalyanasundaram Kamaraj Kandasamy Kannan
Karthikeyan Kasturi Kathirvel Khanna Kulkarni Kumaraswamy Lakshmanan Madhavan Mahadevan Mahalingam Malhotra Manickam
Manoharan Mathew Menon Mishra Mohan Mukherjee Muthukumar Muthusamy Nagarajan Naidu Nambiar Namboothiri Narayanan Natesan
Nayak Neelakandan Niranjan Obulesu Padmanabhan Palaniappan Palanisamy Pandey Panneerselvam Parameswaran Parthasarathy Patel
Pattabhi Periyasamy Perumal Ponnusamy Prakasam Pushpanathan Raghavan Raghunathan Rajagopal Rajamani Rajendran Rajkumar
Ramachandran Ramakrishnan Ramalingam Ramanathan Ramasamy Rangan Rangarajan Rao Rathinam Ravichandran Reddy Sampath Sankaran
Santhanam Saravanan Sarkar Sathiyan Seshadri Sethuraman Shanmugam Sharma Shenoy Singh Sivakumar Sivaraman Somasundaram
Srinivasan Subbaiah Subramaniam Sudarshan Sundararajan Swaminathan Tamilarasan Thangaraj Thangavel Thiagarajan Thirunavukkarasu
Tripathi Udayakumar Uthaman Vaidyanathan Varadarajan Varma Vasudevan Veerappan Velayutham Venkataraman Venugopal Verma
Vijayakumar Viswanathan Yadav Yogeswaran Anbazhagan Arulmozhi Chandrasekaran Elangovan Gajendran Hariharan Illango
Jeyaraman Kalaiselvan Lingam Maharajan Nedumaran Oviyan Pazhani Quraishi Rameshbabu Selvaraj Tharmalingam Umapathy Vairavan
Yuvaraj Ashwath Bhuvanesh Chinnasamy Devadass Ezhilarasan Gurusamy Hemachandran Ilamaran Janakiraman Kesavan Loganathan
Murugesan Nallasamy Omprakash Pitchai Rathnam Sadasivam Thirumurugan Velmurugan Anbarasan Baskaran Dhanapal Easwaran
Francis Gopinath Haridas Ilangovan Jothimani Karunakaran Lakshminarayan Manivannan Nachimuthu Pandiyan Ramaswamy
Sathyamoorthy Thillai Vedhachalam Vellaichamy Abdul Fernandes D'Souza Pereira Thomas George Kurian Varghese Pillai Nair
Warrier Panicker Menon Rajan Shetty Bhandari Kamath Prabhu Pai Hebbar Naik Gaikwad Kulkarni Deshpande Chauhan Saxena Mehta
Kapoor Bansal Goel Sethi Arora Bhatia Dhawan Grover Khurana Lal Oberoi Puri Rastogi Sinha Trivedi Wadhwa
""".split()


def _dedupe(items):
    seen, out = set(), []
    for x in items:
        key = x.lower()
        if key not in seen and not any(r in key for r in RESERVED):
            seen.add(key)
            out.append(x)
    return out


FIRST_NAMES = _dedupe(FIRST_NAMES)
LAST_NAMES = _dedupe(l.replace("'", "") for l in LAST_NAMES)


def assert_pools_valid():
    assert len(FIRST_NAMES) >= 300, len(FIRST_NAMES)
    assert len(LAST_NAMES) >= 240, len(LAST_NAMES)
    assert not any(r in n.lower() for n in FIRST_NAMES + LAST_NAMES for r in RESERVED)


def make_names(n, seed=7):
    """n UNIQUE (first, last) pairs, repeatable.

    Every first name is used at most ceil(n / len(FIRST_NAMES)) times and always with a different
    surname, so the list never looks repetitive and no two students share a full name.
    """
    import random
    assert_pools_valid()
    rng = random.Random(seed)
    firsts, lasts = FIRST_NAMES[:], LAST_NAMES[:]
    rng.shuffle(firsts)
    rng.shuffle(lasts)
    nf, nl = len(firsts), len(lasts)
    pairs, used = [], set()
    for i in range(n):
        f = firsts[i % nf]
        step = 0
        while True:                      # walk the surname list until the pair is new
            l = lasts[(i * 7 + (i // nf) * 13 + step) % nl]
            if (f, l) not in used and l != f:
                break
            step += 1
        used.add((f, l))
        pairs.append((f, l))
    return pairs
