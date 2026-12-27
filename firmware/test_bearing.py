from bearing import AntennaPort, bearing_from_rssi, smooth_direction


def test_front():
    ants = [
        AntennaPort("f", 0),
        AntennaPort("r", 90),
        AntennaPort("b", 180),
        AntennaPort("l", 270),
    ]
    bin_, deg, conf = bearing_from_rssi([(ants[0], -50), (ants[1], -70), (ants[2], -70), (ants[3], -70)])
    assert bin_ == 0
    assert conf > 0.3


def test_smooth():
    assert smooth_direction(0, 1, directions=16) in (0, 1)
    assert smooth_direction(15, 0, directions=16) in (15, 0, 1)


if __name__ == "__main__":
    test_front()
    test_smooth()
    print("ok")